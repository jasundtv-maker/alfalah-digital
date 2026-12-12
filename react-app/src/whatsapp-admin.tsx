import {useEffect,useState} from 'react'
import type {ContentRequest} from './admin-content'

type Status = {enabled:boolean;sender:string|null;counts:Record<string,number>}
const statuses = [
  ['pending','Menunggu'], ['processing','Sedang diproses'], ['accepted','Diterima penyedia'],
  ['rejected','Ditolak penyedia'], ['uncertain','Perlu diperiksa'],
] as const

export function WhatsAppAdmin({request}: {request:ContentRequest}) {
  const [status,setStatus] = useState<Status|null>(null)
  const [message,setMessage] = useState('')
  const [campaign,setCampaign] = useState<string|null>(null)
  const [feedback,setFeedback] = useState('')
  const [busy,setBusy] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const result = await request<Status>('alfalah_whatsapp_status',{})
        if (active) setStatus(result)
      } catch {
        if (active) setFeedback('Pengaturan WhatsApp belum dapat dimuat.')
      }
    }
    void load()
    const timer = window.setInterval(load,30000)
    return () => {active=false;window.clearInterval(timer)}
  },[request])

  async function toggle() {
    if (!status || busy) return
    setBusy(true)
    try {
      await request('alfalah_whatsapp_toggle',{enabled_now:!status.enabled})
      setStatus(await request<Status>('alfalah_whatsapp_status',{}))
      setFeedback('Pengaturan disimpan.')
    } catch {
      setFeedback('Pengaturan belum dapat dikonfirmasi.')
    } finally {
      setBusy(false)
    }
  }

  async function enqueue() {
    if (!message.trim() || busy) return
    if (!campaign && !window.confirm('Antrekan pesan ini untuk seluruh nomor WhatsApp jamaah aktif?')) return
    const id = campaign ?? crypto.randomUUID()
    setCampaign(id)
    setBusy(true)
    try {
      const count = await request<number>('alfalah_whatsapp_enqueue',{campaign_id:id,body:message.trim()})
      setMessage('')
      setCampaign(null)
      setFeedback(count ? count+' nomor masuk antrean.' : 'Tidak ada nomor jamaah aktif yang valid.')
      setStatus(await request<Status>('alfalah_whatsapp_status',{}))
    } catch (error) {
      if ((error as {status?:number}).status === 400) setCampaign(null)
      setFeedback('Antrean belum dapat dikonfirmasi. Jika ada broadcast aktif, tunggu hingga selesai.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="content-editor">
    <h3>WhatsApp Jamaah</h3>
    {status && <>
      <p>Pengirim: {status.sender?'+'+status.sender:'Belum terhubung'}</p>
      <button type="button" role="switch" aria-checked={status.enabled} disabled={busy||(!status.enabled&&!status.sender)} onClick={()=>void toggle()}>
        WA otomatis {status.enabled?'ON':'OFF'}
      </button>
      <p>Jeda pengiriman minimal 5 menit per nomor. Pengiriman memerlukan perangkat WhatsApp dan penjadwal yang terhubung.</p>
      <dl className="cash-totals">{statuses.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{status.counts[key]??0}</dd></div>)}</dl>
      <form className="editor-form" onSubmit={event=>{event.preventDefault();void enqueue()}}>
        <label>Isi pemberitahuan<textarea required maxLength={2000} rows={4} value={message} disabled={busy||campaign!==null} onChange={event=>setMessage(event.target.value)}/></label>
        <button type="submit" disabled={busy}>{campaign?'Periksa atau coba antrean yang sama':'Antrekan broadcast'}</button>
      </form>
    </>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
