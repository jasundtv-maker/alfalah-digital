const headers = { 'Cache-Control': 'no-store' };

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin ||
      !request.headers.get('Content-Type')?.startsWith('application/json')) {
    return Response.json({ error: 'access_denied' }, { status: 403, headers });
  }

  const email = env.ALFALAH_ADMIN_EMAIL?.trim();
  const url = env.VITE_SUPABASE_URL?.replace(/\/$/, '');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (env.VITE_CASH_BACKEND !== 'supabase' || !email || !url || !key?.startsWith('sb_publishable_')) {
    return Response.json({ error: 'login_unavailable' }, { status: 503, headers });
  }

  const body = await request.json().catch(() => null);
  if (typeof body?.password !== 'string' || !body.password || body.password.length > 256) {
    return Response.json({ error: 'invalid_credentials' }, { status: 400, headers });
  }

  try {
    const auth = await fetch(url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: body.password }),
      signal: AbortSignal.timeout(8500),
    });
    if (auth.status === 429) {
      return Response.json({ error: 'try_again_later' }, { status: 429, headers });
    }
    if (auth.status >= 500) {
      return Response.json({ error: 'login_unavailable' }, { status: 503, headers });
    }
    if (!auth.ok) {
      return Response.json({ error: 'invalid_credentials' }, { status: 401, headers });
    }

    const { access_token: token } = await auth.json();
    const check = await fetch(url + '/rest/v1/rpc/alfalah_cash_admin_status', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8500),
    });
    if (!check.ok) {
      return Response.json({ error: 'access_denied' }, { status: 403, headers });
    }
    return Response.json({ token, ready: await check.json() }, { headers });
  } catch {
    return Response.json({ error: 'login_unavailable' }, { status: 503, headers });
  }
}
