import {useEffect,useMemo,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {CashAdmin, useSupabaseCash, useCashBalances, rpc} from './cash-admin'
import '../../dashboard_alfalah.css'
import '../../dashboard_waktu.css'
import './style.css'
import realtime from '../../dashboard_realtime.js'
import {Icon,iconMarkup,motif,silhouette} from './icons'
import {dashboard,dateWib} from './astronomy.mjs'
import banner from '../../banner.png'
import wave from '../../assets/banking-wave.svg'
import mosque from '../../assets/banking-mosque.svg'
import book from '../../assets/banking-book.svg'
import lantern from '../../assets/banking-lantern.svg'

import { CashDetails } from './cash-details'
import type {Calendar} from './calendar-admin'
import { accounts, Agenda, Dkm, rupiah, Share } from './jamaah'
import type {StudySetting} from './jamaah'
import {HijriDateLabel} from './hijri-date'
const vars=document.documentElement.style
for(const [key,value] of Object.entries({'foto-masjid':banner,'gelombang-alfalah':wave,'masjid-grafis':mosque,'lentera-alfalah':lantern,'motif-alfalah':'data:image/svg+xml,'+encodeURIComponent(motif),'siluet-alfalah':'data:image/svg+xml,'+encodeURIComponent(silhouette)}))vars.setProperty('--'+key,'url("'+value+'")')
const prayerIcons:Record<string,string>={Imsak:'imsak',Subuh:'fajar',Terbit:'terbit',Dhuha:'dhuha',Istiwa:'istiwa',Dzuhur:'matahari',Ashar:'ashar',Maghrib:'senja',Isya:'bulan'}
type Notice = {date:string;title:string;body:string}
type SiteContent = {dkm:{role:string;name:string}[]|null;notices:Notice[];study?:StudySetting[]}
function Notices({notices}:{notices:Notice[]|undefined}) {
 if(!notices) return <p>Pengumuman belum dapat dimuat.</p>
 if(!notices.length) return <p>Belum ada pengumuman aktif.</p>
 return <ul className="jamaah-list">{notices.map((item,index)=><li key={item.date+index}><strong>{item.title}</strong><p className="notice-body">{item.body}</p></li>)}</ul>
}
const nav=[['Dashboard','rumah'],['Pengurus DKM','pengurus'],['Jadwal Pengajian','jadwal'],['Pengumuman','pengumuman'],['Share WhatsApp','bagikan'],['Foto Masjid','masjid']] as const
const tabs=[['Hari Ini','kalender'],['Rincian Kas','kas'],['Pengajian','buku'],['Pengumuman','pengumuman']] as const
type Nav=typeof nav[number][0]|'Admin'
type Tab=typeof tabs[number][0]
function MovingTitle({children,heading=false}:{children:string;heading?:boolean}){const Tag=heading?'h1':'h4';return <Tag className="judul-berjalan" tabIndex={0}><span className="judul-berjalan-rel">{[0,1,2].map(i=><span key={i} className="judul-berjalan-teks" aria-hidden={i>0||undefined}>{children}</span>)}</span></Tag>}
function Realtime({view,date,onDay,corrections}:{view:'clock'|'prayer';date:string;onDay:(d:string)=>void;corrections?:Record<string,number>}){
 const ref=useRef<HTMLDivElement>(null)
 const [official,setOfficial]=useState<{rows:Record<string,Record<string,string>>;fetched:Record<string,string>}>({rows:{},fetched:{}})
 useEffect(()=>{
  if(view!=='prayer') return
  const controller=new AbortController()
  const midnight=Date.parse(date+'T00:00:00+07:00')
  const months=[...new Set([-1,0,1].map(day=>dateWib(midnight+day*86400000).slice(0,7)))]
  for(const month of months) {
   void fetch('/api/jadwal-salat?bulan='+month,{signal:controller.signal})
    .then(async response=>{
     if(!response.ok) return
     const result=await response.json()
     if(controller.signal.aborted || !result.rows || !Number.isFinite(Date.parse(result.fetchedAt))) return
     setOfficial(previous=>({rows:{...previous.rows,...result.rows},fetched:{...previous.fetched,[month]:result.fetchedAt}}))
    }).catch(()=>{})
  }
  return ()=>controller.abort()
 },[date,view])
 const data=useMemo(()=>dashboard(date,official.rows,official.fetched,corrections),[date,official,corrections])
 useEffect(()=>{if(!ref.current)return;return realtime({parentElement:ref.current,data:{...data,view,clock:iconMarkup('jam'),sun:iconMarkup('matahari'),mosque:iconMarkup('masjid'),icons:Object.fromEntries(Object.entries(prayerIcons).map(([n,i])=>[n,iconMarkup(i)]))},setTriggerValue:(_key:string,value:string)=>onDay(value)})},[data,view,onDay])
 return <div ref={ref}><div className="waktu-dashboard"/></div>
}
function MoneyCard({name,theme,art,balance}:{name:string;theme:string;art:string;balance?:number|null}){return <article className={'kartu-saldo kartu-'+theme} style={{'--ornamen-kartu':'url("'+art+'")'} as React.CSSProperties}><div className="dekorasi-bank"><span className="chip-kartu"/><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 9q3 3 0 6m4-8q5 5 0 10m4-12q7 7 0 14m4-16q9 9 0 18"/></svg></div><p>{name}</p><strong>{balance == null ? 'Rp —' : rupiah.format(balance)}</strong><small>{balance == null ? 'Saldo belum dapat dimuat' : useSupabaseCash ? 'Saldo Supabase' : 'Saldo Google Sheets'}</small></article>}
function Panel({title,children}:{title:string;children:React.ReactNode}) {
 return <section className="panel"><h2>{title}</h2>{children}</section>
}
function App(){
 const [page,setPage]=useState<Nav>('Dashboard'),[tab,setTab]=useState<Tab>('Hari Ini'),[date,setDate]=useState(()=>dateWib(Date.now())),[online,setOnline]=useState(navigator.onLine)
 useEffect(()=>{const change=()=>setOnline(navigator.onLine);window.addEventListener('online',change);window.addEventListener('offline',change);const timer=setInterval(()=>setDate(dateWib(Date.now())),30000);return()=>{clearInterval(timer);window.removeEventListener('online',change);window.removeEventListener('offline',change)}},[])
 const [updateStatus,setUpdateStatus] = useState('')
 async function checkUpdate() {
  if (!navigator.onLine) {
   setUpdateStatus('Hubungkan internet untuk memeriksa versi.')
   return
  }
  setUpdateStatus('Memeriksa versi…')
  try {
   const registration = await navigator.serviceWorker.getRegistration()
   if (!registration) throw new Error()
   if (!registration.waiting) await registration.update()
   if (registration.waiting) {
    setAvailableUpdate(registration.waiting)
    setUpdateStatus('')
   } else {
    setUpdateStatus(registration.installing ? 'Mengunduh pembaruan…' : 'Versi sudah terbaru.')
   }
  } catch {
   setUpdateStatus('Pemeriksaan gagal. Coba lagi.')
  }
 }
 const [availableUpdate,setAvailableUpdate]=useState<ServiceWorker|null>(null)
 useEffect(() => {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  const workers = navigator.serviceWorker
  let controlled = Boolean(workers.controller)
  let active = true
  let registered: ServiceWorkerRegistration | undefined
  let installing: ServiceWorker | null = null
  const offer = () => {
   if (!active || !workers.controller) return
   const waiting = registered?.waiting ?? (installing?.state === 'installed' ? installing : null)
   if (waiting) {
    setAvailableUpdate(waiting)
    setUpdateStatus('')
   } else if (installing?.state === 'redundant') {
    setUpdateStatus('Unduhan gagal. Coba lagi.')
   }
  }
  const observe = () => {
   installing?.removeEventListener('statechange', offer)
   installing = registered?.installing ?? null
   installing?.addEventListener('statechange', offer)
   offer()
  }
  const onControllerChange = () => {
   if (controlled) location.reload()
   controlled = true
   setUpdateStatus('')
  }
  workers.addEventListener('controllerchange', onControllerChange)
  const registration = workers.register('/sw.js', { updateViaCache: 'none' })
  void registration.then(value => {
   if (!active) return
   registered = value
   registered.addEventListener('updatefound', observe)
   observe()
  }).catch(console.error)
  const update = () => {
   if (document.visibilityState === 'visible' && navigator.onLine) {
    observe()
    if (!registered?.waiting && !registered?.installing) {
     void registration.then(worker => worker.update()).then(observe).catch(console.error)
    }
   }
  }
  document.addEventListener('visibilitychange', update)
  window.addEventListener('online', update)
  window.addEventListener('pageshow', update)
  window.addEventListener('focus', update)
  const timer = window.setInterval(update, 60000)
  return () => {
   active = false
   window.clearInterval(timer)
   registered?.removeEventListener('updatefound', observe)
   installing?.removeEventListener('statechange', offer)
   workers.removeEventListener('controllerchange', onControllerChange)
   document.removeEventListener('visibilitychange', update)
   window.removeEventListener('online', update)
   window.removeEventListener('pageshow', update)
   window.removeEventListener('focus', update)
  }
 }, [])
 const [calendar,setCalendar]=useState<Calendar>()
 const [content,setContent]=useState<SiteContent>()
 const [contentVersion,setContentVersion]=useState(0)
 useEffect(()=>{
  if(!online || !useSupabaseCash) return
  let cancelled=false
  const refresh=()=>{
   void rpc<SiteContent>('alfalah_content_public',{}).then(data=>{if(!cancelled)setContent(data)}).catch(()=>{if(!cancelled)setContent(undefined)})
   void rpc<Calendar>('alfalah_calendar',{}).then(data=>{if(!cancelled)setCalendar(data)}).catch(()=>{})
  }
  refresh()
  const timer=window.setInterval(refresh,90000)
  return ()=>{cancelled=true;window.clearInterval(timer)}
 },[online,contentVersion])
 const cash=useCashBalances(online)
 const balances=cash.balances
 const dateLabel=new Intl.DateTimeFormat('id-ID',{dateStyle:'full',timeZone:'Asia/Jakarta'}).format(new Date(date+'T12:00:00+07:00'))
 function go(next:Nav){setPage(next);setTab('Hari Ini');window.scrollTo({top:0})}
 return <div className="layout"><aside className="sidebar"><div className="identitas-masjid"><img src="/alfalah-logo-192.png" alt="Masjid Jami Al-Falah" width="112" height="112"/></div><p>Mode Aplikasi</p><div className="mode"><button className={page!=='Admin'?'active':''} onClick={()=>go('Dashboard')}><Icon name="grup"/>Jamaah</button><button className={page==='Admin'?'active':''} onClick={()=>go('Admin')}><Icon name="kunci"/>Admin</button></div><nav aria-label="Menu Jamaah"><p>Menu Jamaah</p>{nav.map(([name,icon])=><button key={name} className={page===name?'active':''} onClick={()=>go(name)}><Icon name={icon}/>{name}</button>)}</nav></aside>
 <main><header className="mobile-brand"><img src="/alfalah-logo-192.png" alt="" width="40" height="40"/><strong>Masjid Jami Al-Falah</strong><button className={page==='Admin'?'active':''} aria-pressed={page==='Admin'} onClick={()=>go('Admin')}><Icon name="kunci"/>Admin</button></header>
 {!availableUpdate && <div className="version-check">
  <span role="status">{updateStatus}</span>
  <button type="button" onClick={checkUpdate}>Cek pembaruan</button>
 </div>}
 {availableUpdate && <div className="app-update" role="status">
  <span>Versi baru Al-Falah tersedia.</span>
  <button type="button" onClick={()=>availableUpdate.postMessage({type:'ACTIVATE_UPDATE'})}>Perbarui sekarang</button>
 </div>}
 {!online && <div className="preview-note">Offline · Jadwal estimasi lokal</div>}
 {page==='Dashboard'?<><section className="banner-masjid"><MovingTitle heading>Selamat Datang di Masjid Jami Al-Falah</MovingTitle><p>Assalamu'alaikum Warahmatullahi Wabarakatuh.</p><div className="banner-meta"><p className="banner-tanggal"><Icon name="kalender"/><span>Cianjur · {dateLabel}<HijriDateLabel date={date} online={online}/></span></p><p className="rekening-donasi"><Icon name="kas"/><span>Rekening Donasi BSI <strong>7380500447</strong> a.n. Masjid Jami Al-Falah</span></p></div></section>
 <Realtime view="clock" date={date} onDay={setDate}/><div className="money-grid">{accounts.map((name,i)=><MoneyCard key={name} name={name} theme={['mosque','book','lantern'][i]} art={[mosque,book,lantern][i]} balance={balances?.[i]}/>)}</div>
 <nav className="dashboard-tabs" aria-label="Bagian dashboard">{tabs.map(([name,icon])=><button key={name} className={tab===name?'active':''} onClick={()=>setTab(name)}><Icon name={icon}/>{name}</button>)}</nav>
 {tab==='Hari Ini'?<div className="dashboard-grid"><div><Realtime view="prayer" date={date} onDay={setDate} corrections={calendar?.corrections}/></div><div className="dashboard-side">
  <Panel title="Pengajian Terdekat"><Agenda date={date} compact settings={content?.study} exceptions={calendar?.exceptions}/></Panel>
  <Panel title="Papan Pengumuman"><Notices notices={content?.notices}/></Panel>
 </div></div>:<Panel title={tab}>
  {tab==='Rincian Kas'?<CashDetails online={online}/>:tab==='Pengajian'?<Agenda date={date} settings={content?.study} exceptions={calendar?.exceptions}/>:<Notices notices={content?.notices}/>}
 </Panel>}</>:<Panel title={page}>
  {page==='Pengurus DKM'?<Dkm members={content?.dkm??null}/>:page==='Jadwal Pengajian'?<Agenda date={date} settings={content?.study} exceptions={calendar?.exceptions}/>:page==='Pengumuman'?<Notices notices={content?.notices}/>:page==='Share WhatsApp'?<Share/>:page==='Foto Masjid'?<figure className="mosque-photo"><img src={banner} alt="Foto Masjid Jami Al-Falah" loading="lazy"/><figcaption>Masjid Jami Al-Falah</figcaption></figure>:useSupabaseCash?<CashAdmin today={date} balances={cash.balances} onRecorded={cash.refresh} onContentSaved={()=>setContentVersion(value=>value+1)}/>:<p>Pengaturan Admin belum tersedia.</p>}
 </Panel>}
 </main><nav className="mobile-nav" aria-label="Navigasi bawah">{nav.map(([name,icon],i)=><button key={name} className={page===name?'active':''} onClick={()=>go(name)}><Icon name={icon}/><span>{['Beranda','DKM','Agenda','Info','Bagikan','Foto'][i]}</span></button>)}</nav></div>
}
createRoot(document.getElementById('root')!).render(<App/>)
