import { useEffect, useRef, useState } from 'react'
import {Icon} from './icons'

export const legacy = 'https://masjidjamialfalah.streamlit.app/'
export type StudySetting = {title:string;speaker:string;place:string;time:string}
const weekly = [
  { title: 'Pengajian Salasaan', day: 1, start: '19:30', end: '21:30', rotation: [] },
  { title: 'Pengajian Malam Rebo', day: 2, start: '19:30', end: '21:30', anchor: '2026-06-16', rotation: ['Ustadz Ihin', 'Ustadz Nanang', 'Ustadz Jujun', 'Aang Deden'] },
  { title: 'Pengajian Senenan Ibu-Ibu', day: 1, start: '07:30', end: '09:00', anchor: '2026-06-15', rotation: ['Ustadz Ihin', 'Aang Deden', 'Ustadz Ihin', 'Ustadz Nanang'] },
]
const dayMs = 86400000
const dateFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full' })
const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', timeStyle: 'short' })

function studyAgenda(date: string, now: number, settings: StudySetting[]) {
  const today = Date.parse(date + 'T00:00:00+07:00')
  const weekday = new Date(today + 7 * 3600000).getUTCDay()
  return weekly.map(item => {
    const offset = (item.day - weekday + 7) % 7
    const timeMs = (text: string) => {
      const [hours, minutes] = text.split(':').map(Number)
      return (hours * 60 + minutes) * 60000
    }
    let day = today + offset * dayMs
    const setting = settings.find(entry=>entry.title.trim().toLowerCase()===item.title.toLowerCase())
    const range = setting?.time.trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*WIB)?$/i)
    const afterIsha = /^ba['’]?da\s+isya$/i.test(setting?.time.trim()??'')
    const configuredStart = range ? timeMs(range[1]+':'+range[2]) : undefined
    const configuredEnd = range ? timeMs(range[3]+':'+range[4]) : undefined
    const validRange = configuredStart !== undefined && configuredEnd !== undefined && configuredEnd > configuredStart
    const start = validRange ? configuredStart! : timeMs(item.start)
    const duration = validRange ? configuredEnd! - start : timeMs(item.end) - timeMs(item.start)
    if (day + start + duration <= now) day += 7 * dayMs
    const week = item.anchor ? Math.floor((day - Date.parse(item.anchor + 'T00:00:00+07:00')) / (7 * dayMs)) : 0
    return {
      title: item.title, start: day + start, end: day + start + duration,
      speaker: setting?.speaker.trim() || item.rotation[(week % 4 + 4) % 4],
      place: setting?.place.trim(),
      timeLabel: afterIsha ? setting?.time : undefined,
    }
  }).sort((a, b) => a.start - b.start)
}

export function Agenda({ date, compact = false, settings = [] }: { date: string; compact?: boolean; settings?: StudySetting[] }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const agenda = studyAgenda(date, now, settings)
  const extra = settings.filter(entry => !weekly.some(item => item.title.toLowerCase() === entry.title.trim().toLowerCase()))
  const next = agenda[0]
  const active = next.start <= now
  const seconds = Math.max(0, Math.floor(((active ? next.end : next.start) - now) / 1000))
  const countdown = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
  const schedules = (compact ? agenda.slice(0, 1) : agenda).map(item => ({
    title: item.title,
    date: dateFormat.format(item.start),
    time: item.timeLabel ?? (timeFormat.format(item.start)+'–'+timeFormat.format(item.end)+' WIB'),
    place: item.place,
    speaker: item.speaker,
  }))
  const cards = compact ? schedules : [...schedules, ...extra.map(item => ({...item, date: ''}))]
  return <div className="study-agenda">
    <div className="study-countdown">
      <Icon name="jam"/>
      <span>{next.timeLabel ? 'Waktu mulai mengikuti Isya' : active ? 'Sedang berlangsung' : 'Mulai dalam'}</span>
      {!next.timeLabel && <strong>{countdown}</strong>}
    </div>
    <ul className="study-grid">
      {cards.map((item,index) => <li className="study-card" key={item.title+index}>
        <h3><Icon name="kalender"/>{item.title}</h3>
        {item.date && <p>{item.date}</p>}
        {item.time && <p className="study-time"><Icon name="jam"/>{item.time}</p>}
        {item.place && <p><Icon name="masjid"/>{item.place}</p>}
        {item.speaker && <p><Icon name="orang"/>{item.speaker}</p>}
      </li>)}
    </ul>
    {!compact && <small>Syahriahan Sholawat mengikuti pengumuman DKM.</small>}
    {!settings.length && <small>Jadwal rutin. <a href={legacy}>Periksa perubahan dari DKM</a>.</small>}
  </div>
}

export function LegacyMenu({admin = false}: {admin?: boolean}) {
  return <>
    <p>{admin ? 'Pencatatan dan pengaturan masih dikelola di aplikasi resmi.' : 'Informasi terbaru tersedia di aplikasi resmi.'}</p>
    <a className="button" href={legacy} target="_blank" rel="noreferrer">{admin ? 'Buka Admin Streamlit' : 'Buka aplikasi resmi'}</a>
  </>
}

export function Share() {
  const [message, setMessage] = useState(() => [
    "Assalamu’alaikum Warahmatullahi Wabarakatuh.",
    'Masjid Jami Al-Falah · Kp. Caringin',
    'Aplikasi resmi untuk jadwal dan pengumuman:', legacy,
    'Pratinjau Al-Falah Digital:', location.origin,
    'Jazakumullahu khairan.',
  ].join('\n'))
  return <>
    <label className="share-field">Teks yang akan dibagikan
      <textarea value={message} onChange={event => setMessage(event.target.value)} rows={8} />
    </label>
    {message.trim() && <a className="button" href={'https://wa.me/?text=' + encodeURIComponent(message)} target="_blank" rel="noreferrer">Bagikan ke WhatsApp</a>}
  </>
}

export const accounts = ['Kas Masjid', 'Kas Madrasah', 'Iuran PHBI']
export const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
type Member = { role: string; name: string }
type Summary = { balances: (number | null)[]; dkm: Member[] | null }

export function useSummary(online: boolean, dkmOnly: boolean) {
  const [summary, setSummary] = useState<Summary | null>(null)
  useEffect(() => {
    if (!online) return
    let active = new AbortController()
    const refresh = async () => {
      active.abort()
      const request = new AbortController()
      active = request
      try {
        const response = await fetch(dkmOnly ? '/api/ringkasan?dkm=1' : '/api/ringkasan', { signal: request.signal })
        if (!response.ok) throw new Error('Ringkasan tidak tersedia')
        const data: Summary = await response.json()
        if (!request.signal.aborted) setSummary(data)
      } catch {
        if (!request.signal.aborted) setSummary(null)
      }
    }
    void refresh()
    const timer = setInterval(refresh, 90000)
    return () => { active.abort(); clearInterval(timer) }
  }, [online, dkmOnly])
  return online ? summary : null
}

function DkmRow({title,groups}:{title:string;groups:[string,string[]][]}) {
  const track=useRef<HTMLUListElement>(null)
  if(!groups.length) return null
  function move(direction:number) {
    const rail=track.current
    if(rail) rail.scrollBy({left:direction*rail.clientWidth*.82,behavior:'auto'})
  }
  return <section className="dkm-row" aria-label={title}>
    <header className="dkm-row-header">
      <h3>{title}</h3>
      <div className="dkm-row-controls">
        <button type="button" onClick={()=>move(-1)} aria-label={'Geser '+title+' ke kiri'}>‹</button>
        <button type="button" onClick={()=>move(1)} aria-label={'Geser '+title+' ke kanan'}>›</button>
      </div>
    </header>
    <ul className="dkm-track" ref={track} tabIndex={0} aria-label={'Kartu '+title}>
      {groups.map(([role,names])=><li key={role} className={'dkm-tile'+(role.toLowerCase()==='ketua dkm'?' dkm-tile-chair':'')}>
        <div className="dkm-tile-icon"><Icon name={title==='Bidang DKM'?'grup':'pengurus'}/></div>
        <h4>{role}</h4>
        <ul>{names.map((name,index)=><li key={name+index}>{name}</li>)}</ul>
      </li>)}
    </ul>
  </section>
}

export function Dkm({ members }: { members: Member[] | null }) {
  if (!members?.length) return <LegacyMenu/>
  const byRole = new Map<string, string[]>()
  for (const { role, name } of members) {
    const names = byRole.get(role) ?? []
    names.push(name)
    byRole.set(role, names)
  }
  const groups=Array.from(byRole)
  const isDivision=([role]:[string,string[]])=>/^bidang\b/i.test(role)
  return <div className="dkm-directory">
    <DkmRow title="Pimpinan dan Pengurus Inti" groups={groups.filter(group=>!isDivision(group))}/>
    <DkmRow title="Bidang DKM" groups={groups.filter(isDivision)}/>
  </div>
}

export function Cash({ balances }: { balances: Summary['balances'] }) {
  return <ul className="jamaah-list">{accounts.map((account, index) => {
    const value = balances[index]
    return <li key={account}><strong>{account}</strong><span>{value == null ? 'Saldo belum tersedia' : rupiah.format(value)}</span></li>
  })}</ul>
}
