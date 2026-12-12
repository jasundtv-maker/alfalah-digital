import { useEffect, useState } from 'react'
import { rpc, useSupabaseCash } from './cash-admin'
import { accounts, rupiah } from './jamaah'

const accountIds = ['masjid', 'madrasah', 'rajaban'] as const
type CashAccount = typeof accountIds[number]
type CashReport = {
  income: number
  expense: number
  rows: {date: string; description: string; category: string | null; income: number; expense: number}[]
}
const dateFormat = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium', timeZone:'Asia/Jakarta'})

function exportHistory(account: CashAccount, rows: CashReport['rows']) {
  const escapeCell = (value: string | number) => {
    const text = String(value)
    const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const csv = [
    ['Tanggal', 'Kategori', 'Keterangan', 'Pemasukan (Rp)', 'Pengeluaran (Rp)'],
    ...rows.map(row => [row.date, row.category ?? '', row.description, row.income, row.expense]),
  ].map(line => line.map(escapeCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], {type:'text/csv;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'alfalah-kas-' + account + '-terbaru.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function CashDetails({online}: {online: boolean}) {
  const [account, setAccount] = useState<CashAccount>('masjid')
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{account: CashAccount; report: CashReport | null} | null>(null)

  useEffect(() => {
    if (!online || !useSupabaseCash) return
    let cancelled = false
    const update = (report: CashReport | null) => {
      if (!cancelled) setResult({account, report})
    }
    void rpc<CashReport | null>('alfalah_cash_details', {cash_account: account}).then(update, () => update(null))
    return () => {cancelled = true}
  }, [account, online, version])

  const report = result?.account === account ? result.report : null
  return <div className="cash-details">
    <label>Pilih kas <select value={account} onChange={event => {
      const next = event.target.value as CashAccount
      if (next === account) return
      setResult(null)
      setAccount(next)
    }}>{accountIds.map((id, index) => <option key={id} value={id}>{accounts[index]}</option>)}</select></label>
    {!online ? <p>Rincian kas tersedia saat terhubung ke internet.</p> : !useSupabaseCash ? <p>Rincian kas belum tersedia.</p> :
      report ? <>
        <dl className="cash-totals">
          <div><dt>Total pemasukan</dt><dd>{rupiah.format(report.income)}</dd></div>
          <div><dt>Total pengeluaran</dt><dd>{rupiah.format(report.expense)}</dd></div>
          <div><dt>Saldo</dt><dd>{rupiah.format(report.income - report.expense)}</dd></div>
        </dl>
        <div className="cash-history-heading">
          <h3>Transaksi terbaru</h3>
          {report.rows.length > 0 && <button type="button" onClick={() => exportHistory(account, report.rows)}>Unduh CSV transaksi terbaru</button>}
        </div>
        {report.rows.length === 0 ? <p>Belum ada transaksi.</p> : <ul className="cash-history">
          {report.rows.map((row, index) => <li key={index}>
            <div><strong>{row.description}</strong><small>{dateFormat.format(new Date(row.date + 'T12:00:00+07:00'))}{row.category && ' · ' + row.category}</small></div>
            <div>
              {row.income > 0 && <span className="cash-in">Masuk {rupiah.format(row.income)}</span>}
              {row.expense > 0 && <span className="cash-out">Keluar {rupiah.format(row.expense)}</span>}
            </div>
          </li>)}
        </ul>}
      </> : result?.account === account ? <>
        <p role="status">Rincian kas belum dapat dimuat.</p>
        <button type="button" onClick={() => {setResult(null);setVersion(value => value + 1)}}>Coba lagi</button>
      </> : <p role="status">Memuat rincian kas…</p>}
  </div>
}
