import {useEffect,useState} from 'react'
import type {FormEvent} from 'react'
import type {ContentRequest} from './admin-content'

type Settings = {enabled:boolean;masjid:boolean;madrasah:boolean;rajaban:boolean;pending:number}
type Result = {state:string;destination?:string;sent?:number;attempted?:number}
export type TelegramAction = 'check'|'test'|'process'

const fields = [
  ['enabled','Aktifkan pengiriman Telegram'],
  ['masjid','Laporan Kas Masjid'],
  ['madrasah','Laporan Kas Madrasah'],
  ['rajaban','Laporan Iuran PHBI Rajaban'],
] as const
const messages:Record<string,string> = {
  connected:'Bot dan tujuan Telegram dapat diakses.',
  invalid_bot:'Telegram menolak token bot.',
  invalid_chat:'Bot belum dapat mengakses chat tujuan.',
  not_configured:'Token bot atau tujuan Telegram belum tersedia.',
  sent:'Notifikasi percobaan terkirim.',
  rejected:'Telegram menolak notifikasi percobaan.',
  uncertain:'Status pengiriman belum pasti. Periksa chat tujuan.',
  unavailable:'Layanan Telegram belum bisa dihubungi.',
  rate_limited:'Tunggu satu menit sebelum mengirim percobaan lagi.',
}

export function TelegramAdmin({request, run}:{
  request:ContentRequest
  run:(action:TelegramAction)=>Promise<Result>
}) {
  const [settings,setSettings]=useState<Settings|null>(null)
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [connection,setConnection]=useState('Belum diperiksa')
  const [destination,setDestination]=useState('Belum diperiksa')

  const refresh=async()=>{
    const next=await request<Settings>('alfalah_telegram_settings_read',{})
    setSettings(current=>current?{...current,pending:next.pending}:next)
  }
  useEffect(()=>{
    let alive=true
    request<Settings>('alfalah_telegram_settings_read',{}).then(data=>{if(alive)setSettings(data)})
      .catch(()=>{if(alive)setStatus('Pengaturan belum bisa dimuat. Masuk kembali atau muat ulang halaman.')})
    return ()=>{alive=false}
  },[request])

  async function action(kind:TelegramAction) {
    if(busy) return
    setBusy(true)
    setStatus('')
    try {
      const result=await run(kind)
      const message=messages[result.state]??'Status laporan belum bisa dikonfirmasi.'
      if(kind==='check') {
        setConnection(message)
        setDestination(result.destination??'Belum tersedia')
      }
      setStatus(result.state==='processed'
        ? (result.attempted? 'Terkirim '+result.sent+' dari '+result.attempted+' laporan yang diproses.':'Tidak ada laporan yang menunggu.')
        : message)
      if(kind==='process') await refresh()
    } catch {
      setStatus('Permintaan belum bisa dikonfirmasi. Periksa chat sebelum mengulang pengiriman.')
    } finally {setBusy(false)}
  }

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!settings||busy) return
    setBusy(true)
    setStatus('')
    try {
      await request('alfalah_telegram_settings_save',{
        on_off:settings.enabled,mosque:settings.masjid,school:settings.madrasah,phbi:settings.rajaban,
      })
      setStatus('Pengaturan Telegram tersimpan.')
      await refresh()
    } catch {setStatus('Pengaturan belum bisa disimpan atau diperbarui.')}
    finally {setBusy(false)}
  }

  return <section className="telegram-settings">
    <h3>Notifikasi Telegram</h3>
    <div className="telegram-settings-card">
      <dl><dt>Status koneksi</dt><dd>{connection}</dd><dt>Chat tujuan</dt><dd>{destination}</dd>
        <dt>Laporan siap dikirim</dt><dd>{settings?.pending??'—'}</dd></dl>
      <div className="telegram-buttons">
        <button disabled={busy} onClick={()=>void action('check')}>Periksa koneksi</button>
        <button disabled={busy} onClick={()=>void action('test')}>Kirim notifikasi percobaan</button>
        <button disabled={busy} onClick={()=>void action('process')}>Proses antrean sekarang</button>
      </div>
    </div>
    {settings&&<form className="telegram-settings-card" onSubmit={save}>
      <fieldset disabled={busy}>
        <legend>Jenis pemberitahuan</legend>
        {fields.map(([key,label])=><label key={key}>
          <input type="checkbox" checked={settings[key]} onChange={event=>setSettings({...settings,[key]:event.target.checked})}/>
          {label}
        </label>)}
      </fieldset>
      <button type="submit" disabled={busy}>Simpan pengaturan</button>
    </form>}
    <p role="status">{busy?'Memproses…':status}</p>
  </section>
}
