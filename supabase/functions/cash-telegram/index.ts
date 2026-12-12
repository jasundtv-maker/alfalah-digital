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

async function rpc<T>(name: string, body: object): Promise<T> {
  const response = await fetch(projectUrl + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: {apikey:serviceKey!, Authorization:'Bearer '+serviceKey, 'Content-Type':'application/json'},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('Database request failed')
  return response.status === 204 ? undefined as T : response.json()
}

async function telegram(method: 'getMe'|'getChat'|'sendMessage', payload: object = {}) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(8000),
  })
  const data = await response.json()
  return {ok: response.ok && data.ok === true, rejected:response.status < 500 && data.ok === false}
}

async function sendMessage(text: string) {
  try {
    const response = await telegram('sendMessage', {chat_id:chatId,text})
    return response.ok ? 'sent' : response.rejected ? 'rejected' : 'uncertain'
  } catch {
    // A timeout can occur after Telegram accepts the message.
    return 'uncertain'
  }
}

async function deliver(entry: string, actor: string) {
  const claim = await rpc<Delivery>('alfalah_telegram_claim',{entry,actor})
  if (claim.state !== 'claimed') return claim.state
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
  const outcome = await sendMessage(text)
  await rpc('alfalah_telegram_finish',{entry,outcome})
  return outcome
}

export default { fetch: async (request: Request) => {
  const origin = request.headers.get('Origin') ?? ''
  if (origin && origin !== 'https://alfalahdigital.pages.dev' && !/^https:\/\/[a-z0-9-]+\.alfalahdigital\.pages\.dev$/.test(origin)) {
    return new Response(null, {status:403})
  }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers':'authorization, apikey, content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Cache-Control':'no-store',
    'Vary':'Origin',
  }
  const result = (state:string, status=200, detail:object={}) => Response.json({state,...detail}, {status,headers})
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers})
  if (request.method !== 'POST') return result('unavailable',405)

  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return result('unavailable',401)
  if (!projectUrl || !anonKey || !serviceKey) return result('unavailable',503)
  const {entry,action='deliver'} = await request.json().catch(() => ({})) ?? {}
  if (!['deliver','check','test','process'].includes(action) ||
      (action==='deliver' && (typeof entry!=='string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(entry)))) {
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

    if (action === 'check') {
      const [bot,chat] = await Promise.all([telegram('getMe'),telegram('getChat',{chat_id:chatId})])
      return result(bot.ok && chat.ok ? 'connected' : !bot.ok ? 'invalid_bot' : 'invalid_chat',
        200, {destination:'••••'+chatId.slice(-4)})
    }
    if (action === 'test') {
      if (!await rpc<boolean>('alfalah_telegram_test_claim',{actor:user.id})) return result('rate_limited')
      return result(await sendMessage('🕌 Masjid Jami Al-Falah · React dev\n\nIni notifikasi percobaan dari menu Admin. Tidak ada transaksi kas yang dicatat.'))
    }
    if (action === 'process') {
      const ids = await rpc<string[]>('alfalah_telegram_pending',{actor:user.id})
      const outcomes = await Promise.allSettled(ids.map(id=>deliver(id,user.id)))
      const sent = outcomes.filter(outcome=>outcome.status==='fulfilled'&&outcome.value==='sent').length
      return result('processed',200,{sent,attempted:ids.length})
    }
    return result(await deliver(entry,user.id))
  } catch {
    return result('unavailable',503)
  }
}};
