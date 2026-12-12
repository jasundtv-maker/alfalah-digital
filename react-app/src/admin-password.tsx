import {useState} from 'react'
import type {FormEvent} from 'react'

export function AdminPassword({change}:{
  change:(current:string,next:string)=>Promise<void>
}) {
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(busy) return
    const fields=new FormData(event.currentTarget)
    const current=String(fields.get('password'))
    const next=String(fields.get('newPassword'))
    if(next!==String(fields.get('confirmPassword'))) {
      setStatus('Ulangi kata sandi baru dengan isian yang sama.')
      return
    }
    if(current===next) {
      setStatus('Gunakan kata sandi baru yang berbeda.')
      return
    }
    setBusy(true)
    setStatus('')
    try {await change(current,next)}
    catch(error) {setStatus(error instanceof Error?error.message:'Kata sandi belum bisa diganti.')}
    finally {setBusy(false)}
  }

  return <form className="admin-login admin-password" onSubmit={submit}>
    <h3>Ganti kata sandi</h3>
    <input name="username" value="admin" readOnly autoComplete="username" hidden/>
    <label>Kata sandi saat ini <input name="password" required type="password" maxLength={256} autoComplete="current-password"/></label>
    <label>Kata sandi baru <input name="newPassword" required type="password" minLength={8} maxLength={256} autoComplete="new-password"/></label>
    <label>Ulangi kata sandi baru <input name="confirmPassword" required type="password" minLength={8} maxLength={256} autoComplete="new-password"/></label>
    <small>Minimal 8 karakter. Setelah tersimpan, masuk kembali dengan kata sandi baru.</small>
    <button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan kata sandi'}</button>
    {status&&<p role="status">{status}</p>}
  </form>
}
