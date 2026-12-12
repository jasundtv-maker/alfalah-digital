import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {ContentEditor,contentNames} from './admin-content'
import type {ContentSection} from './admin-content'
import {TelegramAdmin} from './telegram-admin'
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

type Entry = {
  entry_id: string
  cash_account: string
  cash_date: string
  cash_description: string
  cash_income: number
  cash_expense: number
}

export function CashAdmin({ today, onRecorded, onContentSaved }: { today: string; onRecorded: () => void; onContentSaved: () => void }) {
  const [token, setToken] = useState('')
  const [section, setSection] = useState<ContentSection|'kas'|'telegram'>('kas')
  const telegramRequest = useCallback((action:TelegramAction) =>
    request<{state:string;destination?:string;sent?:number;attempted?:number}>('/functions/v1/cash-telegram',{action},token),[token])
  const contentRequest = useCallback(<T,>(name:string,args:object) => rpc<T>(name,args,token),[token])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<Entry | null>(null)

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setStatus('')
    try {
      const response = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ password: String(fields.get('password')) }),
        signal: AbortSignal.timeout(20000),
      })
      if (!response.ok) throw new RequestError(response.status)
      const session: { token: string; ready: boolean } = await response.json()
      setReady(session.ready)
      setToken(session.token)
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
      cash_income: income ? amount : 0,
      cash_expense: income ? 0 : amount,
    }
    setPending(entry)
    setBusy(true)
    setStatus('')
    try {
      await rpc<string>('alfalah_cash_record', entry, token)
      form.reset()
      setPending(null)
      setStatus('Transaksi tersimpan di Supabase.')
      onRecorded()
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
  return <div className="share-field">
    {token ? <>
      <div className="content-actions">
        <button type="button" disabled={busy || pending !== null} onClick={()=>setSection('kas')} aria-pressed={section==='kas'}>Kas</button>
        {(Object.keys(contentNames) as ContentSection[]).map(item=><button type="button" key={item} disabled={busy || pending !== null} aria-pressed={section===item} onClick={()=>setSection(item)}>{contentNames[item]}</button>)}
        <button type="button" disabled={busy || pending !== null} aria-pressed={section==='telegram'} onClick={()=>setSection('telegram')}>Telegram</button>
        <button type="button" disabled={busy} onClick={() => { setToken(''); setStatus(''); setSection('kas') }}>Keluar</button>
      </div>
      {section==='telegram' && <TelegramAdmin request={contentRequest} run={telegramRequest}/>}
      {section!=='kas' && section!=='telegram' && <ContentEditor key={section} section={section} request={contentRequest} onSaved={onContentSaved}/>}
      {section!=='kas'?null:!ready ? <p>Input kas dibuka setelah saldo awal selesai dicocokkan.</p> : <form onSubmit={record}>
        <fieldset disabled={busy || pending !== null}>
          <legend>Input kas</legend>
          <p><label>Kas <select name="account"><option value="masjid">Masjid</option><option value="madrasah">Madrasah</option><option value="rajaban">Iuran PHBI Rajaban</option></select></label></p>
          <p><label>Tanggal <input required type="date" name="date" defaultValue={today} max={today}/></label></p>
          <p><label>Jenis <select name="kind"><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></select></label></p>
          <p><label>Nominal (Rp) <input required type="number" inputMode="numeric" name="amount" min="1" max="999999999999" step="1"/></label></p>
          <label>Keterangan <textarea required name="description" maxLength={500} rows={3}/></label>
        </fieldset>
        <button disabled={busy}>{busy ? 'Menyimpan…' : pending ? 'Coba simpan lagi' : 'Simpan transaksi'}</button>
      </form>}
    </> : <form onSubmit={login}>
      <p><label>Username <input name="username" value="admin" readOnly autoComplete="username"/></label></p>
      <p><label>Kata sandi <input name="password" type="password" required autoComplete="current-password"/></label></p>
      <button disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
    </form>}
    <p role="status">{status}</p>
  </div>
}
