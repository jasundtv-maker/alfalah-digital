import {useEffect, useState} from 'react'
import type {ContentRequest} from './admin-content'
import {rupiah} from './jamaah'

const labels: Record<string,string> = {masjid:'Kas Masjid',madrasah:'Kas Madrasah',rajaban:'Iuran PHBI'}
const pageSize = 50

type Filters = {cash_account:string; start_date:string|null; end_date:string|null; search_text:string}
type Report = {
  count:number; income:number; expense:number
  rows:{id:string; account:string; transaction_date:string; description:string; category:string|null; legacy_operator:string|null; income:number; expense:number}[]
}

export function AdminCashReport({today, request, fixedAccount}: {today:string; request:ContentRequest; fixedAccount?:string}) {
  const [period,setPeriod] = useState(fixedAccount?'all':'month')
  const [date,setDate] = useState(today)
  const [yearInput,setYearInput] = useState(today.slice(0,4))
  const [until,setUntil] = useState(today)
  const [account,setAccount] = useState(fixedAccount??'all')
  const [search,setSearch] = useState('')
  const [filters,setFilters] = useState<Filters|null>(fixedAccount?{cash_account:fixedAccount,start_date:null,end_date:null,search_text:''}:null)
  const [offset,setOffset] = useState(0)
  const [report,setReport] = useState<Report|null>(null)
  const [error,setError] = useState('')
  const [isMonthly,setIsMonthly] = useState(false)
  const [attempt,setAttempt] = useState(0)

  useEffect(() => {
    if (!filters) return
    let active = true
    void request<Report>('alfalah_cash_admin_report',{...filters,page_offset:offset}).then(value => {
      if (active) setReport(value)
    }).catch(() => {
      if (active) setError('Laporan tidak dapat dimuat. Periksa sesi Admin atau pemasangan fungsi laporan.')
    })
    return () => {active = false}
  },[filters,offset,attempt,request])

  function apply() {
    const month = date.slice(0,7)
    const year = period === 'year' ? yearInput : date.slice(0,4)
    const start = period === 'all' ? null : period === 'year' ? year+'-01-01' : period === 'month' ? month+'-01' : date
    const end = period === 'all' ? null : period === 'year' ? year+'-12-31' : period === 'month'
      ? new Date(Date.UTC(Number(year),Number(month.slice(5)),0)).toISOString().slice(0,10)
      : period === 'custom' ? until : date
    setReport(null)
    setError('')
    setOffset(0)
    setIsMonthly(period === 'month' && !search.trim())
    setFilters({cash_account:account,start_date:start,end_date:end,search_text:search.trim()})
    setAttempt(value => value+1)
  }

  function move(next:number) {
    setReport(null)
    setError('')
    setOffset(next)
  }

  const whatsapp = report && filters && isMonthly ? [
    '*Laporan Kas Bulanan Masjid Jami Al-Falah*',
    labels[filters.cash_account] ?? 'Semua kas',
    'Periode '+filters.start_date+' s.d. '+filters.end_date,
    'Pemasukan: '+rupiah.format(report.income),
    'Pengeluaran: '+rupiah.format(report.expense),
    'Selisih periode: '+rupiah.format(report.income-report.expense),
  ].join('\n') : null

  return <section className="cash-details cash-lux-report">
    <header className="cash-report-heading"><small>FINANCIAL OVERVIEW</small><h3>{fixedAccount?'Rincian transaksi':'Laporan Kas'}</h3><p>Rekap dan telusuri transaksi berdasarkan periode.</p></header>
    <form className="cash-report-filters" onSubmit={event => {event.preventDefault();apply()}}>
      {!fixedAccount && <label>Pilih kas<select value={account} onChange={event=>setAccount(event.target.value)}>
        <option value="all">Semua kas</option>
        {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>}
      <label>Periode<select value={period} onChange={event=>setPeriod(event.target.value)}>
        <option value="month">Bulanan</option><option value="day">Harian</option><option value="year">Tahunan</option>
        <option value="custom">Rentang tanggal</option><option value="all">Seluruh riwayat</option>
      </select></label>
      {period!=='all' && <label>{period==='month'?'Bulan':period==='year'?'Tahun':'Tanggal mulai'}
        {period==='month'?<input required type="month" value={date.slice(0,7)} onChange={e=>setDate(e.target.value+'-01')}/>
        :period==='year'?<input required type="number" min="1900" max="9999" value={yearInput} onChange={e=>setYearInput(e.target.value)}/>
        :<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/>}
      </label>}
      {period==='custom' && <label>Tanggal akhir<input required type="date" min={date} value={until} onChange={e=>setUntil(e.target.value)}/></label>}
      <label>Cari transaksi<input type="search" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <button className="cash-gold-button" type="submit">Tampilkan laporan</button>
    </form>
    {error && <p role="status">{error}</p>}
    {filters && !error && !report && <p role="status">Memuat laporan…</p>}
    {report && <>
      <dl className="cash-totals">
        <div><dt>Pemasukan</dt><dd>{rupiah.format(report.income)}</dd></div>
        <div><dt>Pengeluaran</dt><dd>{rupiah.format(report.expense)}</dd></div>
        <div><dt>Selisih periode</dt><dd>{rupiah.format(report.income-report.expense)}</dd></div>
      </dl>
      <p>{report.count} transaksi sesuai filter</p>
      <ul className="cash-history">{report.rows.map(row=><li key={row.id}>
        <div><strong>{row.description}</strong><small>{[row.transaction_date,labels[row.account],row.category,row.legacy_operator].filter(Boolean).join(' · ')}</small></div>
        <div>{row.income>0 && <span className="cash-in">Masuk {rupiah.format(row.income)}</span>}
          {row.expense>0 && <span className="cash-out">Keluar {rupiah.format(row.expense)}</span>}</div>
      </li>)}</ul>
      {(offset>0 || report.count>pageSize) && <nav className="cash-history-heading" aria-label="Halaman laporan">
        <button type="button" disabled={offset===0} onClick={()=>move(offset-pageSize)}>Sebelumnya</button>
        <button type="button" disabled={offset+pageSize>=report.count} onClick={()=>move(offset+pageSize)}>Berikutnya</button>
      </nav>}
      {whatsapp && <details><summary>Draf WhatsApp bulanan</summary>
        <pre style={{whiteSpace:'pre-wrap'}}>{whatsapp}</pre>
        <a href={'https://wa.me/?text='+encodeURIComponent(whatsapp)} target="_blank" rel="noreferrer">Buka draf di WhatsApp</a>
      </details>}
    </>}
  </section>
}
