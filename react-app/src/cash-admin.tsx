import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {ContentEditor,contentNames} from './admin-content'
import type {ContentSection} from './admin-content'
import {TelegramAdmin} from './telegram-admin'
import {CalendarAdmin} from './calendar-admin'
import {CashForm} from './cash-form'
import {WhatsAppAdmin} from './whatsapp-admin'
import {AdminCashReport} from './admin-cash-report'
import mosque from '../../assets/banking-mosque.svg'
import book from '../../assets/banking-book.svg'
import lantern from '../../assets/banking-lantern.svg'
import {rupiah} from './jamaah'
import type {CSSProperties} from 'react'
import {Icon} from './icons'
import {AdminPassword} from './admin-password'
import type {TelegramAction} from './telegram-admin'

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const useSupabaseCash = import.meta.env.DEV || import.meta.env.VITE_CASH_BACKEND === 'supabase'
const cashConfigured = Boolean(url && key)

class RequestError extends Error {
  status: number
  code?: string
  constructor(status: number, code?: string) {
    super('Permintaan Supabase gagal')
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, data: object, token?: string): Promise<T> {
  const response = await fetch(url + path, {
    method: 'POST',
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    cache: 'no-store',
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(path.startsWith('/functions/') ? 28000 : 12000),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new RequestError(response.status, error?.message === 'duplicate_phone' ? error.message : error?.code)
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>
}

export const rpc = <T,>(name: string, data: object, token?: string) =>
  request<T>('/rest/v1/rpc/' + name, data, token)

async function telegramStatus(entry: string, token: string) {
  try {
    const response = await request<{ state: string }>('/functions/v1/cash-telegram', { entry }, token)
    if (response.state === 'sent') return 'Laporan Telegram terkirim.'
    if (response.state === 'disabled') return 'Laporan Telegram untuk kas ini sedang nonaktif.'
    if (response.state === 'not_configured') return 'Telegram belum dikonfigurasi.'
    if (response.state === 'rejected') return 'Telegram menolak laporan.'
    if (response.state === 'sending') return 'Laporan Telegram sedang diproses.'
  } catch {
    // Delivery can finish after a client timeout.
  }
  return 'Status laporan Telegram belum bisa dikonfirmasi.'
}

export function useCashBalances(online: boolean) {
  const [balances, setBalances] = useState<number[] | null>(null)
  const refresh = useCallback(async () => {
    if (!useSupabaseCash || !online || !cashConfigured) return
    try {
      setBalances(await rpc<number[] | null>('alfalah_cash_balances', {}))
    } catch {
      setBalances(null)
    }
  }, [online])
  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, 90000)
    return () => window.clearInterval(timer)
  }, [refresh])
  return { balances: online ? balances : null, refresh }
}

type AdminSession = {token:string;ready:boolean;expiresIn:number;remembered:boolean}

const adminSession = (data:object, token?:string, signal?:AbortSignal) => fetch('/api/admin-login',{
  method:'POST',
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  credentials:'same-origin',
  cache:'no-store',
  body:JSON.stringify(data),
  signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
})

type Entry = {
  entry_id: string
  cash_account: string
  cash_date: string
  cash_description: string
  cash_income: number
  cash_expense: number
  cash_category: string
  cash_operator: string
}

export function CashAdmin({ today, balances, onRecorded, onContentSaved }: { today: string; balances: number[] | null; onRecorded: () => void; onContentSaved: () => void }) {
  const [selectedCash,setSelectedCash]=useState<string|null>(null)
  const [cashTab,setCashTab]=useState<'details'|'add'|'report'>('details')
  const [cashVersion,setCashVersion]=useState(0)
  const [token, setToken] = useState('')
  const [section, setSection] = useState<ContentSection|'kas'|'telegram'|'password'|'whatsapp'|'calendar'>('kas')
  const telegramRequest = useCallback((action:TelegramAction) =>
    request<{state:string;destination?:string;sent?:number;attempted?:number}>('/functions/v1/cash-telegram',{action},token),[token])
  const contentRequest = useCallback(<T,>(name:string,args:object) => rpc<T>(name,args,token),[token])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<Entry | null>(null)
  const [restoring,setRestoring]=useState(true)
  const [expiresAt,setExpiresAt]=useState(0)
  const refreshRequest=useRef<AbortController|null>(null)
  const applySession=useCallback((session:AdminSession)=>{
    setReady(session.ready)
    setToken(session.token)
    setExpiresAt(session.remembered && session.expiresIn>60 ? Date.now()+(session.expiresIn-60)*1000 : 0)
  },[])

  useEffect(()=>{
    if(!cashConfigured) return
    let active=true
    const controller=new AbortController()
    adminSession({action:'restore'},undefined,controller.signal)
      .then(async response=>{if(response.ok){const result:AdminSession=await response.json();if(active)applySession(result)}})
      .catch(()=>{})
      .finally(()=>{if(active)setRestoring(false)})
    return ()=>{active=false;controller.abort()}
  },[applySession])

  useEffect(()=>{
    if(!expiresAt||!token) return
    let active=true
    const controller=new AbortController()
    refreshRequest.current=controller
    const timer=window.setTimeout(async()=>{
      try {
        const response=await adminSession({action:'restore'},undefined,controller.signal)
        if(!active) return
        if(response.ok) {
          const result: AdminSession=await response.json()
          if(active) applySession(result)
        }
      } catch { /* The current access token stays in use until it expires. */ }
    },Math.max(0,expiresAt-Date.now()))
    return ()=>{active=false;controller.abort();window.clearTimeout(timer)}
  },[applySession,expiresAt,token])

  async function signOut() {
    refreshRequest.current?.abort()
    setBusy(true)
    try {
      const response=await adminSession({action:'logout'},token)
      if(!response.ok) throw new Error()
      setToken('')
      setExpiresAt(0)
      setSection('kas')
      setStatus('')
    } catch {
      if(expiresAt) setExpiresAt(Date.now()+30000)
      setStatus('Belum bisa keluar. Periksa koneksi dan coba lagi.')
    }
    finally {setBusy(false)}
  }

  async function changePassword(password:string,newPassword:string) {
    refreshRequest.current?.abort()
    try {
      const response=await adminSession({action:'change_password',password,newPassword},token)
      if(!response.ok) {
        if(response.status===401) throw new Error('Kata sandi saat ini salah.')
        if(response.status===403) throw new Error('Sesi Admin berakhir. Masuk kembali.')
        if(response.status===429) throw new Error('Terlalu banyak percobaan. Coba lagi nanti.')
        throw new Error('Kata sandi belum bisa diganti. Periksa syarat kata sandi dan koneksi.')
      }
    } catch(error) {
      if(expiresAt) setExpiresAt(Date.now()+30000)
      throw error
    }
    setToken('')
    setExpiresAt(0)
    setSection('kas')
    setStatus('Kata sandi berhasil diganti. Masuk kembali dengan kata sandi baru.')
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setStatus('')
    try {
      const response = await adminSession({password:String(fields.get('password')),remember:fields.has('remember')})
      if (!response.ok) throw new RequestError(response.status)
      applySession(await response.json() as AdminSession)
    } catch (error) {
      if (error instanceof RequestError && error.status === 429) {
        setStatus('Terlalu banyak percobaan. Coba lagi nanti.')
      } else if (error instanceof RequestError && error.status < 500) {
        setStatus('Kata sandi salah atau akses Admin Kas belum diberikan.')
      } else {
        setStatus('Login Admin Kas belum tersedia. Coba lagi nanti.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !token || !ready) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const amount = Number(fields.get('amount'))
    const description = String(fields.get('description')).trim()
    if (!pending && (!Number.isSafeInteger(amount) || amount < 1 || !description)) {
      setStatus('Isi keterangan dan nominal rupiah bulat.')
      return
    }
    const income = fields.get('kind') === 'income'
    const entry = pending ?? {
      entry_id: crypto.randomUUID(),
      cash_account: String(fields.get('account')),
      cash_date: String(fields.get('date')),
      cash_description: description,
      cash_category: String(fields.get('category')),
      cash_operator: String(fields.get('operator')).trim(),
      cash_income: income ? amount : 0,
      cash_expense: income ? 0 : amount,
    }
    setPending(entry)
    setBusy(true)
    setStatus('')
    try {
      await rpc<string>('alfalah_cash_record_details', entry, token)
      form.reset()
      setPending(null)
      setStatus('Transaksi tersimpan di Supabase.')
      onRecorded()
      setCashVersion(value=>value+1)
      setStatus('Transaksi tersimpan di Supabase. '+await telegramStatus(entry.entry_id,token))
    } catch (error) {
      if (error instanceof RequestError && [401, 403].includes(error.status)) {
        setToken('')
        setStatus('Sesi atau akses berakhir. Masuk kembali untuk mencoba transaksi yang sama.')
      } else if (error instanceof RequestError && error.status >= 400 && error.status < 500) {
        setPending(null)
        setStatus('Supabase menolak transaksi. Periksa isian atau hubungi pengelola kas.')
      } else {
        setStatus('Status simpan belum pasti. Coba lagi dengan transaksi yang sama.')
      }
    } finally {
      setBusy(false)
    }
  }

  if (!cashConfigured) return <p>Konfigurasi Supabase kas belum tersedia.</p>
  if(restoring) return <p role="status">Memeriksa sesi Admin…</p>
  return <div className="share-field">
    {token ? <>
      <header className="admin-workspace-bar">
        <nav className="admin-sections" aria-label="Menu Admin">
          {([
            ['kas','Kas','kas'],['jamaah',contentNames.jamaah,'grup'],
            ['dkm',contentNames.dkm,'pengurus'],['pengumuman',contentNames.pengumuman,'pengumuman'],
            ['pengajian',contentNames.pengajian,'kalender'],['calendar','Kalender DKM','jadwal'],['whatsapp','WhatsApp','pesan'],['telegram','Telegram','bagikan'],['password','Ganti kata sandi','kunci'],
          ] as const).map(([key,label,icon])=><button type="button" key={key} disabled={busy || pending !== null}
            aria-pressed={section===key} onClick={()=>{setSection(key);setSelectedCash(null);setCashTab('details')}}><Icon name={icon}/>{label}</button>)}
        </nav>
        <button className="admin-signout" type="button" disabled={busy} onClick={()=>void signOut()}>Keluar</button>
      </header>
      {section==='calendar' && <CalendarAdmin request={contentRequest} onSaved={onContentSaved} today={today}/>}
      {section==='whatsapp' && <WhatsAppAdmin request={contentRequest}/>}
      {section==='telegram' && <TelegramAdmin request={contentRequest} run={telegramRequest}/>}
      {section==='password' && <AdminPassword change={changePassword}/>}
      {section!=='calendar' && section!=='whatsapp' && section!=='kas' && section!=='telegram' && section!=='password' && <ContentEditor key={section} section={section} request={contentRequest} onSaved={onContentSaved}/>}
      {section==='kas' && <>
        <header className="cash-lux-header"><div><small>AL-FALAH DIGITAL · KEUANGAN</small><h2>Pengelolaan Kas</h2><p>Pilih rekening kas atau lihat laporan keuangan terpadu.</p></div><button type="button" className="cash-gold-button" disabled={busy||pending!==null} onClick={()=>{setSelectedCash(null);setCashTab(cashTab==='report'?'details':'report')}}><Icon name="grafik"/> Laporan Semua Kas</button></header>
        <div className="money-grid admin-money-grid">{[
          {id:'masjid',name:'Kas Masjid',theme:'mosque',art:mosque},
          {id:'madrasah',name:'Kas Madrasah',theme:'book',art:book},
          {id:'rajaban',name:'Iuran PHBI',theme:'lantern',art:lantern},
        ].map((item,i)=><button type="button" key={item.id} className={'kartu-saldo kartu-'+item.theme} style={{'--ornamen-kartu':'url("'+item.art+'")'} as CSSProperties} aria-expanded={selectedCash===item.id} disabled={busy||pending!==null} onClick={()=>{setSelectedCash(selectedCash===item.id?null:item.id);setCashTab('details')}}>
          <div className="dekorasi-bank"><span className="chip-kartu"/><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 9q3 3 0 6m4-8q5 5 0 10m4-12q7 7 0 14m4-16q9 9 0 18"/></svg></div>
          <p>{item.name}</p><strong>{balances?.[i]==null?'Rp —':rupiah.format(balances[i])}</strong><small>{balances?.[i]==null?'Saldo belum dapat dimuat':'Saldo Supabase'}</small>
        </button>)}</div>
        {cashTab==='report' && <section className="panel admin-cash-panel"><AdminCashReport today={today} request={contentRequest}/><button type="button" onClick={()=>setCashTab('details')}>Tutup laporan</button></section>}
        {selectedCash && <section className="panel admin-cash-panel">
          <nav className="dashboard-tabs" aria-label="Pengelolaan kas">
            <button type="button" aria-pressed={cashTab==='details'} className={cashTab==='details'?'active':''} disabled={busy||pending!==null} onClick={()=>setCashTab('details')}>Rincian Transaksi</button>
            <button type="button" aria-pressed={cashTab==='add'} className={cashTab==='add'?'active':''} disabled={busy||pending!==null} onClick={()=>setCashTab('add')}>+ Tambah Kas</button>
            <button type="button" disabled={busy||pending!==null} onClick={()=>setSelectedCash(null)}>Tutup</button>
          </nav>
          {cashTab==='details'?<AdminCashReport key={selectedCash+cashVersion} fixedAccount={selectedCash} today={today} request={contentRequest}/>:ready?<CashForm key={selectedCash} fixedAccount={selectedCash} donation={false} today={today} balances={balances} busy={busy} pending={pending} onSubmit={record}/>:<p>Input kas dibuka setelah saldo awal selesai dicocokkan.</p>}
        </section>}
      </>}
    </> : <form className="admin-login" onSubmit={login}>
      <p><label>Username <input name="username" value="admin" readOnly autoComplete="username"/></label></p>
      <p><label>Kata sandi <input name="password" type="password" required autoComplete="current-password"/></label></p>
      <label className="admin-remember"><input type="checkbox" name="remember"/> Ingat saya di perangkat ini</label>
      <button disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
    </form>}
    {status&&<p className="editor-feedback" role="status">{status}</p>}
  </div>
}
