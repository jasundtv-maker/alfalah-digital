import {useEffect,useState} from 'react'
import type {ContentRequest} from './admin-content'

type Status = {enabled:boolean;sender:string|null;approved:boolean;verified:boolean;counts:Record<string,number>}
type Review={recipients:{name:string;phone:string}[];history:{campaign:string;created_at:string;total:number;pending:number;accepted:number;needs_review:number}[]}
const templates={
 pemberitahuan:'Assalamu’alaikum. Pemberitahuan dari DKM Masjid Jami Al-Falah: ',
 pengajian:'Assalamu’alaikum. Kami mengundang jamaah untuk mengikuti pengajian di Masjid Jami Al-Falah pada ',
}
const statuses = [
  ['pending','Menunggu'], ['processing','Sedang diproses'], ['accepted','Diterima penyedia'],
  ['rejected','Ditolak penyedia'], ['uncertain','Perlu diperiksa'],
] as const

export function WhatsAppAdmin({request}: {request:ContentRequest}) {
  const [status,setStatus] = useState<Status|null>(null)
  const [review,setReview]=useState<Review>()
  const [selected,setSelected]=useState<string[]>([])
  const [message,setMessage] = useState('')
  const [campaign,setCampaign] = useState<string|null>(null)
  const [feedback,setFeedback] = useState('')
  const [busy,setBusy] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [result,details]=await Promise.all([
          request<Status>('alfalah_whatsapp_status',{}), request<Review>('alfalah_whatsapp_review',{}),
        ])
        if(active){setStatus(result);setReview(details)}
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
    if (!message.trim() || !selected.length || busy) return
    if (!campaign && !window.confirm('Antrekan pesan untuk '+selected.length+' nomor yang dipilih?')) return
    const id = campaign ?? crypto.randomUUID()
    setCampaign(id)
    setBusy(true)
    try {
      const count = await request<number>('alfalah_whatsapp_enqueue_selected',{campaign_id:id,body:message.trim(),recipients:selected})
      setMessage('')
      setSelected([])
      setCampaign(null)
      setFeedback(count ? count+' nomor masuk antrean.' : 'Tidak ada nomor yang masih aktif, atau pesannya sudah masuk antrean sebelumnya.')
      setStatus(await request<Status>('alfalah_whatsapp_status',{}))
      setReview(await request<Review>('alfalah_whatsapp_review',{}))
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
      <button type="button" className="wa-switch" role="switch" aria-label="WA otomatis" aria-checked={status.enabled} disabled={busy||(!status.enabled&&(!status.approved||!status.verified))} onClick={()=>void toggle()}>
        <span>WA otomatis</span>
        <strong>{status.enabled ? 'Aktif' : 'Nonaktif'}</strong>
        <span className="wa-track" aria-hidden="true" />
      </button>
      <p>{status.verified?'Nomor pengirim terverifikasi':'Nomor pengirim belum terverifikasi'}{!status.approved && ' · Menunggu izin pemilik'}</p>
      <p>Jeda pengiriman minimal 5 menit per nomor. Pengiriman memerlukan perangkat WhatsApp dan penjadwal yang terhubung.</p>
      <dl className="cash-totals">{statuses.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{status.counts[key]??0}</dd></div>)}</dl>
      <form className="editor-form" onSubmit={event=>{event.preventDefault();void enqueue()}}>
        <fieldset disabled={busy||campaign!==null}><legend>Pilih jamaah penerima</legend>
          {review?.recipients.map(({name,phone})=><label key={phone}>
            <input type="checkbox" checked={selected.includes(phone)} onChange={event=>setSelected(previous=>
              event.target.checked?[...previous,phone]:previous.filter(number=>number!==phone))}/>
            {name} · ••••{phone.slice(-4)}
          </label>)}
        </fieldset>
        <label>Template pesan<select value="" disabled={busy||campaign!==null} onChange={event=>{
          const key=event.target.value as keyof typeof templates
          if(key)setMessage(templates[key])
        }}>
          <option value="">Pilih template</option><option value="pemberitahuan">Pemberitahuan DKM</option><option value="pengajian">Undangan pengajian</option>
        </select></label>
        <label>Isi pemberitahuan<textarea required maxLength={2000} rows={4} value={message} disabled={busy||campaign!==null} onChange={event=>setMessage(event.target.value)}/></label>
        <button type="submit" disabled={busy||!selected.length}>{campaign?'Periksa atau coba antrean yang sama':'Antrekan broadcast'}</button>
      </form>
      <details><summary>Riwayat broadcast</summary>
        {review?.history.length ? <ul className="cash-history">{review.history.map(item=><li key={item.campaign}>
          <span>{new Date(item.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB</span>
          <span>{item.total} penerima · {item.accepted} diterima penyedia · {item.pending} menunggu · {item.needs_review} lainnya</span>
        </li>)}</ul> : <p>Belum ada riwayat.</p>}
      </details>
    </>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
