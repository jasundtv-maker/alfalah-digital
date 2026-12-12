const source = 'https://docs.google.com/spreadsheets/d/18Af7MohqKRIOlU9XuGCCmXeSaPfqOv8_DWrGH65Zqtc/gviz/tq';

function readCsv(csv) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted && char === '"' && csv[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"' && (quoted || !field)) {
      quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(field);
      field = '';
      if (char === '\n') {
        rows.push(row);
        row = [];
      }
    } else if (quoted || char !== '\r') {
      field += char;
    }
  }
  if (quoted) throw new Error('Invalid CSV');
  if (row.length || field) rows.push([...row, field]);
  return rows;
}

async function readSheet(name, columns) {
  try {
    const url = new URL(source);
    url.search = new URLSearchParams({ sheet: name, tqx: 'out:csv' });
    const response = await fetch(url, { signal: AbortSignal.timeout(6500) });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/csv')) return null;
    const [header, ...rows] = readCsv(await response.text());
    // Google can serve a different tab when the requested tab is absent.
    if (JSON.stringify(header) !== JSON.stringify(columns)) return null;
    return rows.filter(row => row.some(value => value.trim()));
  } catch {
    return null;
  }
}

function rupiah(value) {
  const amount = value?.trim() ?? '';
  if (!amount) return 0;
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(amount)) return NaN;
  const integer = Number(amount.replaceAll(',', ''));
  return Number.isSafeInteger(integer) ? integer : NaN;
}

function balance(rows, mosque = false) {
  if (!rows) return null;
  let total = 0;
  for (const row of rows) {
    if (mosque) {
      const kind = row[1]?.trim().toLowerCase();
      if (kind === 'pemasukan') total += rupiah(row[4]);
      else if (kind === 'pengeluaran') total -= rupiah(row[4]);
      else return null;
    } else {
      total += rupiah(row[2]) - rupiah(row[3]);
    }
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}

export async function onRequestGet({ request } = {}) {
  const dkmRequest = readSheet('Struktur DKM', ['Tingkat', 'Jabatan', 'Nama']);
  const formatDkm = rows => rows?.flatMap(([, role, name]) => role?.trim() && name?.trim() ? [{ role, name }] : []) ?? null;
  const headers = { 'Cache-Control': 'no-store' };
  if (request && new URL(request.url).searchParams.get('dkm') === '1') {
    return Response.json({ balances: [], dkm: formatDkm(await dkmRequest) }, { headers });
  }
  const ledger = ['Tanggal', 'Keterangan', 'Masuk', 'Keluar', 'Petugas'];
  const [mosque, school, rajaban, dkm] = await Promise.all([
    readSheet('Kas Masjid', ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Jumlah', 'Petugas']),
    readSheet('Kas Madrasah', ledger),
    readSheet('Kas Rajaban', ledger),
    dkmRequest,
  ]);
  return Response.json({
    balances: [balance(mosque, true), balance(school), balance(rajaban)],
    dkm: formatDkm(dkm),
  }, { headers });
}
