begin;

create function public.alfalah_cash_record_details(
  entry_id uuid, cash_account text, cash_date date,
  cash_description text, cash_income bigint, cash_expense bigint, cash_category text, cash_operator text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.alfalah_cash_admin_status() then
    raise exception using errcode = '55000', message = 'cash_ledger_not_reconciled';
  end if;
  if cash_date > (now() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22023', message = 'cash_date_in_future';
  end if;
  if cash_income is null or cash_expense is null or (cash_income > 0) = (cash_expense > 0)
     or cash_category is null or cash_operator is null or char_length(btrim(cash_operator)) not between 1 and 120
     or (cash_income > 0 and cash_category not in ('Infaq Jumat','Kotak Amal','Kotak Amal Senenan','Donatur','Iuran PHBI','Lainnya'))
     or (cash_expense > 0 and cash_category not in ('Perlengkapan','Pembangunan','Listrik','Kebersihan','Lainnya')) then
    raise exception using errcode = '22023', message = 'invalid_cash_details';
  end if;
  insert into alfalah_cash.ledger (id, account, transaction_date, description, income, expense, created_by, category, legacy_operator)
  values (entry_id, cash_account, cash_date, btrim(cash_description), cash_income, cash_expense, auth.uid(), cash_category, btrim(cash_operator))
  on conflict (id) do nothing;

  if not exists (
    select 1 from alfalah_cash.ledger where id = entry_id and created_by = auth.uid()
    and account = cash_account and transaction_date = cash_date and description = btrim(cash_description)
    and income = cash_income and expense = cash_expense
    and category = cash_category and legacy_operator = btrim(cash_operator)
  ) then
    raise exception using errcode = '23505', message = 'cash_entry_conflict';
  end if;

  return entry_id;
end;
$$;
revoke all on function public.alfalah_cash_record_details(uuid, text, date, text, bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.alfalah_cash_record_details(uuid, text, date, text, bigint, bigint, text, text) to authenticated;

commit;
