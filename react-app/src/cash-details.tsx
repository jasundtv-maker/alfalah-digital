import { useEffect, useState } from 'react'
import { rpc, useSupabaseCash } from './cash-admin'
import { accounts, rupiah } from './jamaah'

const transactionsPerPage = 5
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
  const [page, setPage] = useState(0)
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
  const start = page * transactionsPerPage
  const total = report?.rows.length ?? 0
  return <div className="cash-details cash-details-compact">
    <label>Pilih kas <select value={account} onChange={event => {
      const next = event.target.value as CashAccount
      if (next === account) return
      setResult(null)
      setPage(0)
      setAccount(next)
    }}>{accountIds.map((id, index) => <option key={id} value={id}>{accounts[index]}</option>)}</select></label>
    {!online ? <p>Rincian kas tersedia saat terhubung ke internet.</p> : !useSupabaseCash ? <p>Rincian kas belum tersedia.</p> :
      report ? <>
        <dl className="cash-totals">
          <div><dt>Total pemasukan</dt><dd>{rupiah.format(report.income)}</dd></div>
          <div><dt>Total pengeluaran</dt><dd>{rupiah.format(report.expense)}</dd></div>
          <div><dt>Saldo</dt><dd>{rupiah.format(report.income - report.expense)}</dd></div>
        </dl>
        <details className="cash-history-panel">
          <summary>
            <span className="cash-history-chevron" aria-hidden="true"/>
            <strong>Transaksi terbaru</strong>
            <span className="cash-history-count">{total} transaksi</span>
          </summary>
          {total === 0 ? <p>Belum ada transaksi.</p> : <>
            <ul className="cash-history">
              {report.rows.slice(start, start + transactionsPerPage).map((row, index) => <li key={start + index}>
                <div><strong>{row.description}</strong><small>{dateFormat.format(new Date(row.date + 'T12:00:00+07:00'))}{row.category && ' · ' + row.category}</small></div>
                <div className="cash-history-amount">
                  {row.income > 0 && <span className="cash-in">Masuk {rupiah.format(row.income)}</span>}
                  {row.expense > 0 && <span className="cash-out">Keluar {rupiah.format(row.expense)}</span>}
                </div>
              </li>)}
            </ul>
            <div className="cash-history-footer">
              {total > transactionsPerPage && <nav aria-label="Halaman transaksi terbaru">
                <button type="button" aria-label="Halaman sebelumnya" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button>
                <small aria-live="polite">{start + 1}–{Math.min(start + transactionsPerPage, total)} dari {total}</small>
                <button type="button" aria-label="Halaman berikutnya" disabled={start + transactionsPerPage >= total} onClick={() => setPage(page + 1)}>›</button>
              </nav>}
              <button type="button" onClick={() => exportHistory(account, report.rows)}>Unduh CSV transaksi terbaru</button>
            </div>
          </>}
        </details>
      </> : result?.account === account ? <>
        <p role="status">Rincian kas belum dapat dimuat.</p>
        <button type="button" onClick={() => {setResult(null);setPage(0);setVersion(value => value + 1)}}>Coba lagi</button>
      </> : <p role="status">Memuat rincian kas…</p>}
  </div>
}
