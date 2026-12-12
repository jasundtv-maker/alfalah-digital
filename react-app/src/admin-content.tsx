import {useEffect,useRef,useState} from 'react'
import {Icon} from './icons'
import type {FormEvent} from 'react'

type Row = Record<string, string>
type Document = {version:number;entries:Row[]}
type Field = {key:string;label:string;kind?:'long'|'date'|'number'|'phone';options?:readonly string[];required?:boolean}
export type ContentSection = 'jamaah'|'dkm'|'pengumuman'|'pengajian'
export type ContentRequest = <T>(name:string,args:object)=>Promise<T>
export const contentNames: Record<ContentSection,string> = {
  jamaah:'Jamaah', dkm:'Pengurus DKM', pengumuman:'Pengumuman', pengajian:'Pengaturan Pengajian',
}

const contentIcons:Record<ContentSection,string> = {jamaah:'grup',dkm:'pengurus',pengumuman:'pengumuman',pengajian:'kalender'}
const addLabels:Record<ContentSection,string> = {jamaah:'Tambah jamaah',dkm:'Tambah pengurus',pengumuman:'Tambah pengumuman',pengajian:'Tambah pengaturan'}

const name = {key:'name',label:'Nama',required:true}
const fields: Record<ContentSection,Field[]> = {
  jamaah:[name,{key:'gender',label:'Jenis kelamin',options:['','L','P']},
    {key:'phone',label:'Nomor WhatsApp',kind:'phone'},
    {key:'active',label:'Aktif',options:['Ya','Tidak'],required:true},{key:'notes',label:'Catatan',kind:'long'}],
  dkm:[name,{key:'level',label:'Kelompok',required:true},{key:'role',label:'Jabatan',required:true}],
  pengumuman:[{key:'title',label:'Judul',required:true},{key:'date',label:'Mulai (WIB)',kind:'date',required:true},
    {key:'body',label:'Isi',kind:'long',required:true},{key:'hours',label:'Aktif (jam, 0 untuk tetap)',kind:'number',required:true}],
  pengajian:[{key:'title',label:'Kegiatan',required:true},{key:'speaker',label:'Pengisi manual'},
    {key:'place',label:'Tempat'},{key:'time',label:'Jam'},{key:'notes',label:'Catatan',kind:'long'}],
}

export function ContentEditor({section, request, onSaved}: {section:ContentSection;request:ContentRequest;onSaved:()=>void}) {
  const [doc,setDoc] = useState<Document|null>(null)
  const [index,setIndex] = useState<number|null>(null)
  const [draft,setDraft] = useState<Row>({})
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState('')
  const [search,setSearch] = useState('')
  const [generation,setGeneration] = useState(0)
  const rotationTitle = draft.title?.trim().toLowerCase()
  const showRotation = section === 'pengajian' &&
    (rotationTitle === 'pengajian malam rebo' || rotationTitle === 'pengajian senenan ibu-ibu')
  const columns = showRotation ? [...fields[section], ...[1,2,3,4].map(number => ({
    key:'speaker_week_'+number, label:'Pengisi rotasi '+number,
  } as Field))] : fields[section]
  const isJamaah=section==='jamaah'
  const listRef=useRef<HTMLUListElement>(null)
  const query=search.trim().toLowerCase()
  const visibleRows=doc?.entries.flatMap((row,i)=>
    Object.values(row).some(value=>value.toLowerCase().includes(query))?[{row,i}]:[])??[]
  function scrollCards(direction:number) {
    const list=listRef.current
    if(list) list.scrollBy({left:direction*list.clientWidth*.86,behavior:'auto'})
  }
  useEffect(()=>{
    let cancelled=false
    request<Document>('alfalah_content_admin_read',{section_name:section}).then(data=>{
      if(!cancelled) setDoc(data)
    }).catch(()=>{if(!cancelled) setStatus('Data gagal dimuat. Muat ulang atau masuk kembali.')})
    return ()=>{cancelled=true}
  },[section,request,generation])

  function edit(rowIndex:number) {
    setIndex(rowIndex)
    const defaults=Object.fromEntries(columns.map(field=>[field.key,field.key==='hours'?'24':field.options?.[0]??'']))
    setDraft(rowIndex===-1?defaults:{...doc?.entries[rowIndex]})
    setStatus('')
  }

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!doc || index===null || busy) return
    const row=Object.fromEntries(columns.map(field=>[field.key,draft[field.key]?.trim()??'']))
    if(section==='jamaah') row.phone=row.phone.replace(/[^0-9]/g,'').replace(/^0/,'62')
    const entries=[...doc.entries]
    if(index===-1) entries.push(row)
    else entries[index]=row
    setBusy(true)
    setStatus('')
    try {
      const version=await request<number>('alfalah_content_admin_save',{section_name:section, expected_version:doc.version,new_entries:entries})
      setDoc({version,entries})
      setIndex(null)
      setStatus('Tersimpan di Supabase.')
      onSaved()
    } catch(error) {
      const code=(error as {code?:string}).code
      setStatus(code==='40001'?'Data berubah di sesi lain. Muat ulang sebelum menyunting lagi.':code==='duplicate_phone'?'Nomor WhatsApp sudah terdaftar.':'Gagal menyimpan. Periksa isian dan sesi Admin.')
    } finally {setBusy(false)}
  }

  return <section className="content-editor">
    <header className="editor-heading">
      <h3><Icon name={contentIcons[section]}/>{contentNames[section]}</h3>
      {doc && index===null && <button type="button" className="editor-primary" onClick={()=>edit(-1)}>{addLabels[section]}</button>}
    </header>
    {doc && index===null && <>
      <div className="editor-toolbar">
        <label className="editor-search">Cari {contentNames[section].toLowerCase()}
          <input type="search" value={search} onChange={event=>{
            setSearch(event.target.value)
            if(listRef.current) listRef.current.scrollLeft=0
          }}/>
        </label>
        <div className="editor-controls">
          <span>{visibleRows.length} data</span>
          {!isJamaah && <>
          <button type="button" aria-label="Geser kartu ke kiri" onClick={()=>scrollCards(-1)} disabled={!visibleRows.length}>‹</button>
          <button type="button" aria-label="Geser kartu ke kanan" onClick={()=>scrollCards(1)} disabled={!visibleRows.length}>›</button>
          </>}
        </div>
      </div>
      {!visibleRows.length?<p className="editor-feedback">{query?'Data tidak ditemukan.':'Belum ada data.'}</p>:
        <ul className={isJamaah?'editor-jamaah-grid':'editor-rail'+(visibleRows.length>5?' editor-rail-compact':'')} ref={isJamaah?undefined:listRef} aria-label={'Daftar '+contentNames[section]} tabIndex={isJamaah?undefined:0}>
          {visibleRows.map(({row,i})=><li key={i} className="editor-card">
            <div className="editor-card-head"><strong>{row.name??row.title}</strong>
              {section==='jamaah' && <span className={'editor-state'+(row.active==='Ya'?' is-active':'')}>{row.active==='Ya'?'Aktif':'Nonaktif'}</span>}
            </div>
            <span className="editor-card-detail">{row.role||row.phone||row.place||(row.date&&row.date.replace('T',' '))||row.level||row.time||''}</span>
            <button type="button" className="editor-edit" onClick={()=>edit(i)} aria-label={'Edit '+(row.name??row.title)}>Edit</button>
          </li>)}
        </ul>}
    </>}
    {index!==null && <form className="editor-form" onSubmit={save}>
      <fieldset disabled={busy}><legend>{index===-1?'Tambah data':'Edit data'}</legend>
        {columns.map(field=>{
          const value=draft[field.key]??''
          const change=(event:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>setDraft({...draft,[field.key]:event.target.value})
          return <label key={field.key}>{field.label}
            {field.options?<select value={value} required={field.required} onChange={change}>{field.options.map(option=><option key={option}>{option}</option>)}</select>
            :field.kind==='long'?<textarea value={value} required={field.required} maxLength={field.key==='body'?5000:500} onChange={change}/>
            :<input type={field.kind==='date'?'datetime-local':field.kind==='number'?'number':field.kind==='phone'?'tel':'text'} value={value} required={field.required}
              maxLength={field.kind==='phone'?22:500} min={field.kind==='number'?0:undefined} max={field.kind==='number'?99999:undefined} onChange={change}/>}
          </label>
        })}
      </fieldset>
      <div className="content-actions"><button className="editor-primary" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</button><button type="button" disabled={busy} onClick={()=>setIndex(null)}>Batal</button></div>
    </form>}
    {status&&<p className="editor-feedback" role="status">{status}</p>}
    {(!doc&&status || status.startsWith('Data berubah'))&&<button onClick={()=>{setIndex(null);setDoc(null);setStatus('');setGeneration(generation+1)}}>Muat ulang data</button>}
  </section>
}
