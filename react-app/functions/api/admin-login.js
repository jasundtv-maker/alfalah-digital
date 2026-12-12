const cookieName = '__Host-alfalah-admin';
const maxAge = 30 * 24 * 60 * 60;

function sessionCookie(value, age = maxAge) {
  return cookieName + '=' + encodeURIComponent(value) + '; Path=/; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Strict';
}

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  const respond = (body, status = 200, cookie) => Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) },
  });
  if (request.headers.get('Origin') !== origin ||
      !request.headers.get('Content-Type')?.startsWith('application/json')) {
    return respond({ error: 'access_denied' }, 403);
  }

  const email = env.ALFALAH_ADMIN_EMAIL?.trim();
  const url = env.VITE_SUPABASE_URL?.replace(/\/$/, '');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (env.VITE_CASH_BACKEND !== 'supabase' || !email || !url || !key?.startsWith('sb_publishable_')) {
    return respond({ error: 'login_unavailable' }, 503);
  }

  const body = await request.json().catch(() => null);
  const action = body?.action ?? 'login';
  const clear = sessionCookie('', 0);
  const rawCookie = request.headers.get('Cookie')?.split(';')
    .map(value => value.trim()).find(value => value.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1);
  const bearer = request.headers.get('Authorization');
  let refreshToken;
  try { refreshToken = rawCookie ? decodeURIComponent(rawCookie) : undefined; } catch { refreshToken = undefined; }

  const supabase = (path, {method = 'POST', authorization, payload} = {}) => fetch(url + path, {
    method,
    headers: { apikey: key, 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
    signal: AbortSignal.timeout(8000),
  });
  const signIn = password => supabase('/auth/v1/token?grant_type=password',{payload:{email,password}});
  const validPassword = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
  const verifiedSession = async response => {
    const session = await response.json();
    const check = await supabase('/rest/v1/rpc/alfalah_cash_admin_status',{
      authorization:'Bearer '+session.access_token, payload:{},
    });
    if (!check.ok || session.user?.email?.toLowerCase() !== email.toLowerCase()) return null;
    return {token:session.access_token, refresh:session.refresh_token, expiresIn:session.expires_in,
      userId:session.user.id, ready:await check.json()};
  };
  const revoke = authorization => supabase('/auth/v1/logout?scope=local',{authorization}).catch(()=>null);

  try {
    if (action === 'logout') {
      if (bearer?.startsWith('Bearer ')) await revoke(bearer);
      return respond({ ok: true }, 200, clear);
    }
    if (action === 'change_password') {
      if (!bearer?.startsWith('Bearer ')) return respond({ error:'access_denied' }, 403);
      if (!validPassword(body?.password) || !validPassword(body?.newPassword) ||
          body.newPassword.length < 8 || body.password === body.newPassword) {
        return respond({error:'invalid_new_password'},400);
      }
      const identity = await supabase('/auth/v1/user',{method:'GET',authorization:bearer});
      if (!identity.ok) return respond({error:'access_denied'},403);
      const user = await identity.json();
      const auth = await signIn(body.password);
      if (auth.status === 429) return respond({error:'try_again_later'},429);
      if (!auth.ok) return respond({error:'invalid_credentials'},auth.status>=500?503:401);
      const session = await verifiedSession(auth);
      if (!session || session.userId !== user.id) return respond({error:'access_denied'},403);
      const authorization='Bearer '+session.token;
      const changed = await supabase('/auth/v1/user',{
        method:'PUT',authorization,payload:{password:body.newPassword},
      });
      if (!changed.ok) {
        await revoke(authorization);
        return respond({error:'password_change_failed'},changed.status>=500?503:400);
      }
      await supabase('/auth/v1/logout?scope=global',{authorization}).catch(()=>null);
      await revoke(bearer);
      return respond({ok:true},200,clear);
    }

    const restoring = action === 'restore';
    if (restoring && !refreshToken) return respond({error:'no_session'},401,clear);
    if (!restoring && (action!=='login' || !validPassword(body?.password))) {
      return respond({error:'invalid_credentials'},400);
    }
    const auth = restoring
      ? await supabase('/auth/v1/token?grant_type=refresh_token',{payload:{refresh_token:refreshToken}})
      : await signIn(body.password);
    if (auth.status === 429) return respond({error:'try_again_later'},429);
    if (auth.status >= 500) return respond({error:'login_unavailable'},503);
    if (!auth.ok) return respond({error:'invalid_credentials'},401,restoring?clear:undefined);

    const session=await verifiedSession(auth);
    if (!session) return respond({error:'access_denied'},403,clear);
    const remembered=restoring||body?.remember===true;
    return respond({token:session.token,ready:session.ready,expiresIn:session.expiresIn,remembered},
      200,remembered&&session.refresh?sessionCookie(session.refresh):clear);
  } catch {
    return respond({error:'login_unavailable'},503);
  }
}
