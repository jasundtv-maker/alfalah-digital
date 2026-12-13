import {useEffect,useState} from 'react'
import type {ContentRequest} from './admin-content'

export const prayerNames = ['Imsak','Subuh','Terbit','Dhuha','Dzuhur','Ashar','Maghrib','Isya'] as const
export const studyNames = ['Pengajian Salasaan','Pengajian Malam Rebo','Pengajian Senenan Ibu-Ibu'] as const

export type AgendaException = {date:string;title:string;mode:'cancel'|'change'|'special';start:string;end:string;speaker:string;place:string;notes:string}
export type Calendar = {version:number;corrections:Record<string,number>;exceptions:AgendaException[]}

export function CalendarAdmin({request,onSaved,today}: {request:ContentRequest;onSaved:()=>void;today:string}) {
  const [calendar,setCalendar]=useState<Calendar|null>(null)
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [scheduleRows,setScheduleRows]=useState<Record<number,boolean>>({})

  useEffect(()=>{
    let active=true
    void request<Calendar>('alfalah_calendar',{}).then(value=>{if(active)setCalendar(value)})
      .catch(()=>{if(active)setStatus('Pengaturan kalender belum dapat dimuat.')})
    return ()=>{active=false}
  },[request])

  async function save() {
    if(!calendar || busy) return
    setBusy(true)
    try {
      const version=await request<number>('alfalah_calendar_save',{expected_version:calendar.version,settings:calendar})
      setCalendar({...calendar,version})
      setStatus('Kalender tersimpan.')
      onSaved()
    } catch {
      setStatus('Kalender gagal disimpan. Periksa isian, atau muat ulang jika diubah admin lain.')
    } finally {setBusy(false)}
  }

  function edit(index:number, change:Partial<AgendaException>) {
    setCalendar(previous=>previous && {...previous,exceptions:previous.exceptions.map((row,i)=>i===index?{...row,...change}:row)})
  }
  if(!calendar) return <p role="status">{status||'Memuat pengaturan kalender…'}</p>
  return <form className="content-editor editor-form calendar-lux" onSubmit={event=>{event.preventDefault();void save()}}>
    <header className="cash-report-heading"><small>AL-FALAH DIGITAL · AGENDA</small><h3>Kalender DKM</h3><p>Atur koreksi waktu salat dan perubahan agenda pengajian.</p></header>
    <fieldset className="calendar-prayers" disabled={busy}><legend>Koreksi waktu salat (menit)</legend>
      <p>Koreksi DKM diterapkan pada jadwal resmi SIHAT Cianjur. Waktu Istiwa tetap dihitung dari posisi matahari.</p>
      {prayerNames.map(name=><label key={name}>{name}
        <input type="number" min={-15} max={15} step={1} value={calendar.corrections[name]??0}
          onChange={event=>setCalendar({...calendar,corrections:{...calendar.corrections,[name]:Number(event.target.value)}})}/>
      </label>)}
    </fieldset>
    <fieldset className="calendar-exceptions" disabled={busy}><legend>Pengecualian agenda</legend>
      {calendar.exceptions.map((row,index)=><details key={index} open={row.date>=today||undefined}>
        <summary>{row.date} · {row.title||'Jadwal khusus'}</summary>
        <label>Tanggal kegiatan<input required type="date" value={row.date} onChange={e=>edit(index,{date:e.target.value})}/></label>
        <label>Tindakan<select value={row.mode==='change'&&(scheduleRows[index]||row.start||row.end||row.place)?'schedule':row.mode} onChange={e=>{
          const choice=e.target.value
          const mode=(choice==='schedule'?'change':choice) as AgendaException['mode']
          edit(index,{mode,title:mode==='special'?'':studyNames.includes(row.title as typeof studyNames[number])?row.title:studyNames[0],start:'',end:'',place:''})
          setScheduleRows(previous=>({...previous,[index]:choice==='schedule'}))
        }}><option value="cancel">Libur / batal</option><option value="change">Ganti pengisi saja</option><option value="schedule">Ubah jadwal atau tempat</option><option value="special">Jadwal khusus</option></select></label>
        {row.mode==='special'
          ? <label>Nama kegiatan<input required maxLength={120} value={row.title} onChange={e=>edit(index,{title:e.target.value})}/></label>
          : <label>Pengajian<select value={row.title} onChange={e=>edit(index,{title:e.target.value})}>{studyNames.map(name=><option key={name}>{name}</option>)}</select></label>}
        {row.mode!=='cancel' && <>
          <label>Pengisi<input required={row.mode==='change'&&!scheduleRows[index]&&!row.start&&!row.end&&!row.place} maxLength={120} value={row.speaker} onChange={e=>edit(index,{speaker:e.target.value})}/></label>
          {row.mode==='change'&&!scheduleRows[index]&&!row.start&&!row.end&&!row.place?<p>Waktu dan tempat otomatis mengikuti jadwal rutin.</p>:<>
          <label>Mulai<input type="time" required={row.mode==='special'||!!row.end} value={row.start} onChange={e=>edit(index,{start:e.target.value})}/></label>
          <label>Selesai<input type="time" required={row.mode==='special'||!!row.start} value={row.end} onChange={e=>edit(index,{end:e.target.value})}/></label>
          <label>Tempat<input maxLength={120} value={row.place} onChange={e=>edit(index,{place:e.target.value})}/></label>
          </>}
        </>}
        <label>Catatan publik<input maxLength={250} value={row.notes} onChange={e=>edit(index,{notes:e.target.value})}/></label>
        <button type="button" onClick={()=>{setScheduleRows({});setCalendar({...calendar,exceptions:calendar.exceptions.filter((_,i)=>i!==index)})}}>Hapus dari draf</button>
      </details>)}
      <button className="calendar-add" type="button" disabled={calendar.exceptions.length>=100} onClick={()=>setCalendar({...calendar,exceptions:[...calendar.exceptions,{date:today,title:studyNames[0],mode:'change',start:'',end:'',speaker:'',place:'',notes:''}]})}>+ Tambah pengecualian</button>
    </fieldset>
    <button className="cash-gold-button calendar-save" type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan kalender'}</button>
    {status && <p role="status">{status}</p>}
  </form>
}
