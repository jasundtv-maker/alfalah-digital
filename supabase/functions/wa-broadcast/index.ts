import "jsr:@supabase/functions-js/edge-runtime.d.ts";

type Item = {id:number;phone:string;message:string}

export default {fetch: async (request: Request) => {
  const schedulerKey = Deno.env.get('ALFALAH_WA_SCHEDULER_KEY')
  const provider = Deno.env.get('ALFALAH_FONNTE_TOKEN')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (request.method !== 'POST') return new Response(null,{status:405})
  if (!schedulerKey || request.headers.get('X-Alfalah-Scheduler') !== schedulerKey) {
    return new Response(null,{status:401})
  }
  if (!provider || !url || !serviceKey) return new Response(null,{status:503})
  const rpc = (name:string, body:object) => fetch(url+'/rest/v1/rpc/'+name, {
    method:'POST', headers:{apikey:serviceKey, Authorization:'Bearer '+serviceKey, 'Content-Type':'application/json'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(6000),
  })
  try {
    const profileResponse=await fetch('https://api.fonnte.com/device',{
      method:'POST',headers:{Authorization:provider},signal:AbortSignal.timeout(6000),
    })
    const profile=await profileResponse.json()
    const connected=profileResponse.ok && profile.status===true && profile.device_status==='connect'
    const check=await rpc('alfalah_whatsapp_verify_device',{
      device_number:typeof profile.device==='string'?profile.device:'',
      connected,
    })
    if(!check.ok||await check.json()!==true) return new Response(null,{status:409})
    if(new URL(request.url).searchParams.get('check')==='1') return Response.json({device:'verified'})
    const claim = await rpc('alfalah_whatsapp_claim',{})
    if (!claim.ok) return new Response(null,{status:503})
    const item:Item|null = await claim.json()
    if (!item) return new Response(null,{status:204})
    let outcome = 'uncertain'
    try {
      const result = await fetch('https://api.fonnte.com/send',{
        method:'POST', headers:{Authorization:provider},
        body:new URLSearchParams({target:item.phone,message:item.message,countryCode:'62'}),
        signal:AbortSignal.timeout(20000),
      })
      const data = await result.json()
      if (result.ok && data.status === true) outcome = 'accepted'
      else if (result.status < 500 && data.status === false) outcome = 'rejected'
    } finally {
      const finished = await rpc('alfalah_whatsapp_finish',{queue_id:item.id,outcome})
      if (!finished.ok) throw new Error('Could not record provider outcome')
    }
    return Response.json({state:outcome})
  } catch {
    return new Response(null,{status:503})
  }
}};
