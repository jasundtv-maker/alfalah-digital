"""Generate a one-time transaction for a verified Al-Falah workbook snapshot.

Run with openpyxl installed. Redirect stdout to a local private file and use
Supabase's SQL Editor. Keep the resulting SQL out of Git.
"""

import argparse
import json
from datetime import date, datetime
from decimal import Decimal
from uuid import NAMESPACE_URL, uuid5

from openpyxl import load_workbook


SHEETS = {"masjid": "Kas Masjid", "madrasah": "Kas Madrasah", "rajaban": "Kas Rajaban"}


def amount(value):
    number = Decimal(str(0 if value in (None, "") else value))
    if not number.is_finite() or number != number.to_integral_value() or not 0 <= number <= 999999999999:
        raise ValueError("Nominal rupiah tidak valid")
    return int(number)


def application_date(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return date.fromisoformat(str(value).strip()).isoformat()


def text(value):
    return "" if value is None else str(value).strip()


def rows(workbook, account, sheet):
    values = iter(workbook[sheet].values)
    headers = list(next(values))
    required = {"Tanggal", "Keterangan", "Petugas"} | (
        {"Jenis", "Kategori", "Jumlah"} if account == "masjid" else {"Masuk", "Keluar"}
    )
    if not required <= set(headers):
        raise ValueError(f"Kolom tidak sesuai pada {sheet}")
    for position, cells in enumerate(values, start=2):
        if not any(cell is not None and cell != "" for cell in cells):
            continue
        row = dict(zip(headers, cells))
        if account == "masjid":
            kind = text(row["Jenis"]).lower()
            if kind not in {"pemasukan", "pengeluaran"}:
                raise ValueError(f"Jenis transaksi tidak valid pada {sheet}, baris {position}")
            value = amount(row["Jumlah"])
            income, expense = (value, 0) if kind == "pemasukan" else (0, value)
        else:
            income, expense = amount(row["Masuk"]), amount(row["Keluar"])
        description = text(row["Keterangan"]) or "Transaksi lama tanpa keterangan"
        if not (income or expense) or len(description) > 500:
            raise ValueError(f"Transaksi tidak valid pada {sheet}, baris {position}")
        yield {
            "id": str(uuid5(NAMESPACE_URL, f"alfalah-cash-import/{account}/{position}")),
            "account": account,
            "transaction_date": application_date(row["Tanggal"]),
            "description": description,
            "income": income,
            "expense": expense,
            "category": text(row.get("Kategori")) or None,
            "legacy_operator": text(row["Petugas"]) or None,
        }


def sql_literal(value):
    delimiter = "$alfalah$"
    while delimiter in value:
        delimiter = delimiter[:-1] + "x$"
    return f"{delimiter}{value}{delimiter}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("--expected", nargs=3, type=int, required=True, metavar=("MASJID", "MADRASAH", "RAJABAN"))
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    workbook = load_workbook(args.workbook, read_only=True, data_only=True)
    try:
        data = {account: list(rows(workbook, account, sheet)) for account, sheet in SHEETS.items()}
    finally:
        workbook.close()
    observed = [sum(row["income"] - row["expense"] for row in entries) for entries in data.values()]
    if observed != args.expected or any(not entries for entries in data.values()):
        raise SystemExit(f"Saldo backup tidak cocok: {observed}")
    if args.verify_only:
        for (account, entries), balance in zip(data.items(), observed):
            print(f"{account}: {len(entries)} transaksi, saldo {balance}")
        return

    records = [row for entries in data.values() for row in entries]
    payload = sql_literal(json.dumps(records, ensure_ascii=False))
    block = f"""begin
  if exists (select 1 from alfalah_cash.ledger)
     or exists (select 1 from alfalah_cash.settings where reconciled_at is not null) then
    raise exception 'Buku kas sudah berisi data';
  end if;

  insert into alfalah_cash.ledger
    (id, account, transaction_date, description, income, expense, category, legacy_operator)
  select id, account, transaction_date, description, income, expense, category, legacy_operator
  from jsonb_to_recordset({payload}::jsonb)
    as records(id uuid, account text, transaction_date date, description text, income bigint,
               expense bigint, category text, legacy_operator text);

  update alfalah_cash.settings set reconciled_at = now() where singleton;
  if (select count(*) from alfalah_cash.ledger) <> {len(records)}
     or public.alfalah_cash_balances() is distinct from '{json.dumps(observed)}'::jsonb then
    raise exception 'Rekonsiliasi gagal';
  end if;
end;"""
    print(f"""begin;
lock table alfalah_cash.settings in exclusive mode;
lock table alfalah_cash.ledger in exclusive mode;
do {sql_literal(block)};
commit;""")


if __name__ == "__main__":
    main()
