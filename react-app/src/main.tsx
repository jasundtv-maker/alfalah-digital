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

import { accounts, Agenda, Cash, Dkm, LegacyMenu, legacy, rupiah, Share, useSummary } from './jamaah'
import type {StudySetting} from './jamaah'
const vars=document.documentElement.style
for(const [key,value] of Object.entries({'foto-masjid':banner,'gelombang-alfalah':wave,'masjid-grafis':mosque,'lentera-alfalah':lantern,'motif-alfalah':'data:image/svg+xml,'+encodeURIComponent(motif),'siluet-alfalah':'data:image/svg+xml,'+encodeURIComponent(silhouette)}))vars.setProperty('--'+key,'url("'+value+'")')
const prayerIcons:Record<string,string>={Imsak:'imsak',Subuh:'fajar',Terbit:'terbit',Dhuha:'dhuha',Istiwa:'istiwa',Dzuhur:'matahari',Ashar:'ashar',Maghrib:'senja',Isya:'bulan'}
type Notice = {date:string;title:string;body:string}
type SiteContent = {dkm:{role:string;name:string}[]|null;notices:Notice[];study?:StudySetting[]}
function Notices({notices}:{notices:Notice[]|undefined}) {
 if(!notices) return <LegacyMenu/>
 if(!notices.length) return <p>Belum ada pengumuman aktif.</p>
 return <ul className="jamaah-list">{notices.map((item,index)=><li key={item.date+index}><strong>{item.title}</strong><p className="notice-body">{item.body}</p></li>)}</ul>
}
const nav=[['Dashboard','rumah'],['Pengurus DKM','pengurus'],['Jadwal Pengajian','jadwal'],['Pengumuman','pengumuman'],['Share WhatsApp','bagikan']] as const
const tabs=[['Hari Ini','kalender'],['Rincian Kas','kas'],['Pengajian','buku'],['Pengumuman','pengumuman']] as const
type Nav=typeof nav[number][0]|'Admin'
type Tab=typeof tabs[number][0]
function MovingTitle({children,heading=false}:{children:string;heading?:boolean}){const Tag=heading?'h1':'h4';return <Tag className="judul-berjalan" tabIndex={0}><span className="judul-berjalan-rel">{[0,1,2].map(i=><span key={i} className="judul-berjalan-teks" aria-hidden={i>0||undefined}>{children}</span>)}</span></Tag>}
function Realtime({view,date,onDay}:{view:'clock'|'prayer';date:string;onDay:(d:string)=>void}){
 const ref=useRef<HTMLDivElement>(null)
 const data=useMemo(()=>dashboard(date),[date])
 useEffect(()=>{if(!ref.current)return;return realtime({parentElement:ref.current,data:{...data,view,clock:iconMarkup('jam'),sun:iconMarkup('matahari'),mosque:iconMarkup('masjid'),icons:Object.fromEntries(Object.entries(prayerIcons).map(([n,i])=>[n,iconMarkup(i)]))},setTriggerValue:(_key:string,value:string)=>onDay(value)})},[data,view,onDay])
 return <div ref={ref}><div className="waktu-dashboard"/></div>
}
function MoneyCard({name,theme,art,balance}:{name:string;theme:string;art:string;balance?:number|null}){return <article className={'kartu-saldo kartu-'+theme} style={{'--ornamen-kartu':'url("'+art+'")'} as React.CSSProperties}><div className="dekorasi-bank"><span className="chip-kartu"/><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 9q3 3 0 6m4-8q5 5 0 10m4-12q7 7 0 14m4-16q9 9 0 18"/></svg></div><p>{name}</p><strong>{balance == null ? 'Rp —' : rupiah.format(balance)}</strong><small>{balance == null ? 'Lihat saldo di aplikasi resmi' : useSupabaseCash ? 'Saldo Supabase' : 'Saldo Google Sheets'}</small></article>}
function Panel({title,children}:{title:string;children:React.ReactNode}) {
 return <section className="panel"><h2>{title}</h2>{children}</section>
}
function App(){
 const [page,setPage]=useState<Nav>('Dashboard'),[tab,setTab]=useState<Tab>('Hari Ini'),[date,setDate]=useState(()=>dateWib(Date.now())),[online,setOnline]=useState(navigator.onLine)
 useEffect(()=>{const change=()=>setOnline(navigator.onLine);window.addEventListener('online',change);window.addEventListener('offline',change);const timer=setInterval(()=>setDate(dateWib(Date.now())),30000);return()=>{clearInterval(timer);window.removeEventListener('online',change);window.removeEventListener('offline',change)}},[])
 useEffect(() => {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  const workers = navigator.serviceWorker
  let controlled = Boolean(workers.controller)
  const onControllerChange = () => {
   if (controlled) location.reload()
   controlled = true
  }
  workers.addEventListener('controllerchange', onControllerChange)
  const registration = workers.register('/sw.js', { updateViaCache: 'none' })
  registration.catch(console.error)
  const update = () => {
   if (document.visibilityState === 'visible' && navigator.onLine) {
    void registration.then((worker) => worker.update()).catch(console.error)
   }
  }
  document.addEventListener('visibilitychange', update)
  window.addEventListener('online', update)
  return () => {
   workers.removeEventListener('controllerchange', onControllerChange)
   document.removeEventListener('visibilitychange', update)
   window.removeEventListener('online', update)
  }
 }, [])
 const summary=useSummary(online && !useSupabaseCash, false)
 const [content,setContent]=useState<SiteContent>()
 const [contentVersion,setContentVersion]=useState(0)
 useEffect(()=>{
  if(!online || !useSupabaseCash) return
  let cancelled=false
  const refresh=()=>void rpc<SiteContent>('alfalah_content_public',{}).then(data=>{if(!cancelled)setContent(data)}).catch(()=>{if(!cancelled)setContent(undefined)})
  refresh()
  const timer=window.setInterval(refresh,90000)
  return ()=>{cancelled=true;window.clearInterval(timer)}
 },[online,contentVersion])
 const cash=useCashBalances(online)
 const balances=useSupabaseCash ? cash.balances : summary?.balances
 const dateLabel=new Intl.DateTimeFormat('id-ID',{dateStyle:'full',timeZone:'Asia/Jakarta'}).format(new Date(date+'T12:00:00+07:00'))
 function go(next:Nav){setPage(next);setTab('Hari Ini');window.scrollTo({top:0})}
 return <div className="layout"><aside className="sidebar"><div className="identitas-masjid"><img src="/alfalah-logo-192.png" alt="Masjid Jami Al-Falah" width="112" height="112"/></div><p>Mode Aplikasi</p><div className="mode"><button className={page!=='Admin'?'active':''} onClick={()=>go('Dashboard')}><Icon name="grup"/>Jamaah</button><button className={page==='Admin'?'active':''} onClick={()=>go('Admin')}><Icon name="kunci"/>Admin</button></div><nav aria-label="Menu Jamaah"><p>Menu Jamaah</p>{nav.map(([name,icon])=><button key={name} className={page===name?'active':''} onClick={()=>go(name)}><Icon name={icon}/>{name}</button>)}</nav></aside>
 <main><header className="mobile-brand"><img src="/alfalah-logo-192.png" alt="" width="40" height="40"/><strong>Masjid Jami Al-Falah</strong><button className={page==='Admin'?'active':''} aria-pressed={page==='Admin'} onClick={()=>go('Admin')}><Icon name="kunci"/>Admin</button></header>
 <div className="preview-note">Versi React · pratinjau migrasi · {online?(useSupabaseCash?'Kas melalui Supabase':'Perubahan data melalui aplikasi resmi'):'Offline — jadwal estimasi lokal'}. <a href={legacy} target="_blank" rel="noreferrer">Aplikasi resmi lama</a></div>
 {page==='Dashboard'?<><section className="banner-masjid"><MovingTitle heading>Selamat Datang di Masjid Jami Al-Falah</MovingTitle><p>Assalamu'alaikum Warahmatullahi Wabarakatuh.</p><div className="banner-meta"><p className="banner-tanggal"><Icon name="kalender"/>Cianjur · {dateLabel}</p><p className="rekening-donasi"><Icon name="kas"/><a href={legacy}>Informasi donasi Masjid Jami Al-Falah</a></p></div></section>
 <Realtime view="clock" date={date} onDay={setDate}/><div className="money-grid">{accounts.map((name,i)=><MoneyCard key={name} name={name} theme={['mosque','book','lantern'][i]} art={[mosque,book,lantern][i]} balance={balances?.[i]}/>)}</div>
 <nav className="dashboard-tabs" aria-label="Bagian dashboard">{tabs.map(([name,icon])=><button key={name} className={tab===name?'active':''} onClick={()=>setTab(name)}><Icon name={icon}/>{name}</button>)}</nav>
 {tab==='Hari Ini'?<div className="dashboard-grid"><div><Realtime view="prayer" date={date} onDay={setDate}/></div><div className="dashboard-side">
  <Panel title="Pengajian Terdekat"><Agenda date={date} compact settings={content?.study}/></Panel>
  <Panel title="Papan Pengumuman"><Notices notices={content?.notices}/></Panel>
 </div></div>:<Panel title={tab}>
  {tab==='Rincian Kas'?<Cash balances={balances??[]}/>:tab==='Pengajian'?<Agenda date={date} settings={content?.study}/>:<Notices notices={content?.notices}/>}
 </Panel>}</>:<Panel title={page}>
  {page==='Pengurus DKM'?<Dkm members={(useSupabaseCash?content?.dkm:summary?.dkm)??null}/>:page==='Jadwal Pengajian'?<Agenda date={date} settings={content?.study}/>:page==='Pengumuman'?<Notices notices={content?.notices}/>:page==='Share WhatsApp'?<Share/>:useSupabaseCash?<CashAdmin today={date} balances={cash.balances} onRecorded={cash.refresh} onContentSaved={()=>setContentVersion(value=>value+1)}/>:<LegacyMenu admin/>}
 </Panel>}
 </main><nav className="mobile-nav" aria-label="Navigasi bawah">{nav.map(([name,icon],i)=><button key={name} className={page===name?'active':''} onClick={()=>go(name)}><Icon name={icon}/><span>{['Beranda','DKM','Agenda','Info','Bagikan'][i]}</span></button>)}</nav></div>
}
createRoot(document.getElementById('root')!).render(<App/>)
