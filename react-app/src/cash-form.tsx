import {useState} from 'react'
import type {FormEvent} from 'react'
import {Icon} from './icons'
import {rupiah} from './jamaah'

const cashAccounts = [
  {id:'masjid',label:'Kas Masjid',icon:'masjid',theme:'blue'},
  {id:'madrasah',label:'Kas Madrasah',icon:'buku',theme:'purple'},
  {id:'rajaban',label:'Iuran PHBI Rajaban',icon:'kalender',theme:'teal'},
] as const

type Props = {
  fixedAccount?:string
  donation:boolean
  today:string
  balances:number[]|null
  busy:boolean
  pending:{cash_account:string;cash_date:string;cash_description:string;cash_income:number;cash_expense:number;cash_category:string;cash_operator:string}|null
  onSubmit:(event:FormEvent<HTMLFormElement>)=>void
}

export function CashForm({fixedAccount,donation,today,balances,busy,pending,onSubmit}:Props) {
  const [account,setAccount]=useState<string>('masjid')
  const [kind,setKind]=useState('income')
  const [amount,setAmount]=useState('')
  const baseDate = donation && Number(today.slice(8)) <= 2
    ? new Date(Date.parse(today.slice(0,7)+'-01T00:00:00Z')-86400000).toISOString().slice(0,10)
    : today
  const [date,setDate]=useState(baseDate)
  const [description,setDescription]=useState(donation?'Kotak amal masjid':'')
  const [category,setCategory]=useState(donation?'Kotak Amal':'Lainnya')
  const [operator,setOperator]=useState('')
  const categories=donation?['Kotak Amal','Kotak Amal Senenan']:kind==='income'
    ? ['Infaq Jumat','Kotak Amal','Kotak Amal Senenan','Donatur','Iuran PHBI','Lainnya']
    : ['Perlengkapan','Pembangunan','Listrik','Kebersihan','Lainnya']
  const selected=pending?.cash_account??fixedAccount??account
  const direction=pending?(pending.cash_income?'income':'expense'):kind
  const nominal=pending?(pending.cash_income||pending.cash_expense):Number(amount)
  const selectedAccount=cashAccounts.find(item=>item.id===selected)??cashAccounts[0]
  const formatted=nominal>0?rupiah.format(nominal):'Rp —'
  const locked=busy||pending!==null

  return <form className="cash-entry" onSubmit={onSubmit} onReset={()=>{setAmount('');setDescription(donation?'Kotak amal masjid':'');setDate(baseDate);setOperator('')}}>
    <div className="cash-entry-main">
      {fixedAccount ? <input type="hidden" name="account" value={selected}/> : <fieldset className="cash-choice" disabled={locked}>
        <legend>Pilih kas</legend>
        <div className="cash-account-grid">{cashAccounts.map((item,index)=><label key={item.id} className={'cash-option cash-option-'+item.theme}>
          <input type="radio" name="account" value={item.id} checked={selected===item.id} onChange={()=>setAccount(item.id)}/>
          <span className="cash-option-face">
            <Icon name={item.icon}/>
            <strong>{item.label}</strong>
            <small>{balances?.[index]==null?'Saldo belum tersedia':rupiah.format(balances[index])}</small>
          </span>
        </label>)}</div>
      </fieldset>}

      <fieldset className="cash-fields" disabled={locked}>
        <legend>Detail transaksi</legend>
        <div className="cash-definition">
          {donation ? <input type="hidden" name="kind" value="income"/> : <fieldset className="cash-directions">
            <legend>Jenis transaksi</legend>
            <div className="cash-direction-options">
              <label><input type="radio" name="kind" value="income" checked={direction==='income'} onChange={()=>{setKind('income');setCategory('Lainnya')}}/><span>↙ Pemasukan</span></label>
              <label><input type="radio" name="kind" value="expense" checked={direction==='expense'} onChange={()=>{setKind('expense');setCategory('Lainnya')}}/><span>↗ Pengeluaran</span></label>
            </div>
          </fieldset>}
          <label className="cash-control"><span>{donation?'Tanggal buka kotak amal':'Tanggal'}</span>
            <input required type="date" name="date" value={pending?.cash_date??date} max={today} onChange={event=>setDate(event.target.value)}/>
          </label>
        </div>
        <label className="cash-control"><span>Nominal transaksi</span>
          <span className="cash-rupiah-input"><span aria-hidden="true">Rp</span><input required type="number" inputMode="numeric" name="amount"
            min="1" max="999999999999" step="1" placeholder="0" value={pending?nominal:amount} onChange={event=>setAmount(event.target.value)}/></span>
        </label>
        <label className="cash-control"><span>{donation?'Jenis kotak amal':'Kategori'}</span>
          <select name="category" value={pending?.cash_category??category} onChange={event=>{
            const next=event.target.value
            setCategory(next)
            if(donation) {
              setDescription(next==='Kotak Amal Senenan'?'Kotak amal Senenan madrasah':'Kotak amal masjid')
              setAccount(next==='Kotak Amal Senenan'?'madrasah':'masjid')
            }
          }}>{categories.map(value=><option key={value}>{value}</option>)}</select>
        </label>
        <label className="cash-control"><span>Petugas</span>
          <input required name="operator" maxLength={120} value={pending?.cash_operator??operator} onChange={event=>setOperator(event.target.value)}/>
        </label>
        <label className="cash-control"><span>Keterangan</span>
          <textarea required name="description" value={pending?.cash_description??description} maxLength={500} rows={3}
            placeholder="Contoh: Setoran kotak amal Jumat" onChange={event=>setDescription(event.target.value)}/>
        </label>
      </fieldset>
    </div>
    <section className={'cash-receipt cash-receipt-'+selectedAccount.theme} aria-label="Ringkasan transaksi">
      <h3>Ringkasan transaksi</h3>
      <small>{selectedAccount.label}</small>
      <strong className={'cash-receipt-value cash-receipt-'+direction}>{formatted}</strong>
      <span>{direction==='income'?'Pemasukan':'Pengeluaran'}</span>
      <button type="submit" disabled={busy}><Icon name="kas"/>{busy?'Menyimpan…':pending?'Coba simpan lagi':'Simpan transaksi'}</button>
    </section>
  </form>
}
