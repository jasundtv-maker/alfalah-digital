import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const projectUrl = Deno.env.get('SUPABASE_URL')
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const token = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim()
const chatId = Deno.env.get('TELEGRAM_CHAT_ID')?.trim()

const names: Record<string, string> = {
  masjid: 'Kas Masjid',
  madrasah: 'Kas Madrasah',
  rajaban: 'Iuran PHBI Rajaban',
}
const rupiah = new Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', maximumFractionDigits:0})

type Delivery = {state:string;account?:string;date?:string;description?:string;income?:number;expense?:number;balance?:number}

async function rpc(name: string, body: object) {
  const response = await fetch(projectUrl + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: {apikey:serviceKey!, Authorization:'Bearer '+serviceKey, 'Content-Type':'application/json'},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('Database request failed')
  return response
}

export default { fetch: async (request: Request) => {
  const origin = request.headers.get('Origin') ?? ''
  if (origin && !/^https:\/\/[a-z0-9-]+\.alfalahdigital\.pages\.dev$/.test(origin)) {
    return new Response(null, {status:403})
  }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers':'authorization, apikey, content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Cache-Control':'no-store',
    'Vary':'Origin',
  }
  const result = (state:string, status=200) => Response.json({state}, {status,headers})
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers})
  if (request.method !== 'POST') return result('unavailable',405)

  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return result('unavailable',401)
  if (!projectUrl || !anonKey || !serviceKey) return result('unavailable',503)
  const {entry} = await request.json().catch(() => ({})) ?? {}
  if (typeof entry !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(entry)) {
    return result('unavailable',400)
  }

  try {
    const auth = await fetch(projectUrl + '/auth/v1/user', {
      headers: {apikey:anonKey,Authorization:authorization},
      signal: AbortSignal.timeout(5000),
    })
    if (!auth.ok) return result('unavailable',401)
    const user = await auth.json()
    if (!user.id || user.app_metadata?.alfalah_cash_admin !== true) return result('unavailable',403)
    if (!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token) || !chatId || !/^-?\d+$/.test(chatId)) {
      return result('not_configured')
    }

    const claim: Delivery = await (await rpc('alfalah_telegram_claim',{entry,actor:user.id})).json()
    if (claim.state !== 'claimed') return result(claim.state)
    let outcome = 'uncertain'
    try {
      const text = [
        '🕌 APP MASJID JAMI AL-FALAH',
        '',
        'Transaksi kas tersimpan · React dev',
        'Kas: ' + names[claim.account!],
        'Tanggal: ' + claim.date + ' (WIB)',
        ...(claim.income ? ['Pemasukan: ' + rupiah.format(claim.income)] : []),
        ...(claim.expense ? ['Pengeluaran: ' + rupiah.format(claim.expense)] : []),
        'Keterangan: ' + claim.description,
        'Saldo saat laporan: ' + rupiah.format(claim.balance!),
        'ID transaksi: ' + entry,
      ].join('\n')
      const response = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({chat_id:chatId,text}),
        signal:AbortSignal.timeout(8000),
      })
      const delivery = await response.json()
      if (response.ok && delivery.ok === true) outcome='sent'
      else if (response.status < 500 && delivery.ok === false) outcome='rejected'
    } catch {
      // A timeout can occur after Telegram delivered the message. Do not send it again.
    }
    await rpc('alfalah_telegram_finish',{entry,outcome})
    return result(outcome)
  } catch {
    return result('unavailable',503)
  }
} };
