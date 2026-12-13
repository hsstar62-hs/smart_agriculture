const projectUrl = 'https://ebsxgelffzaykdizmnnt.supabase.co'

/** Fixed upstream; forward the caller's key/session, never a service-role key. */
export async function onRequest({ request, env }) {
  const incoming = new URL(request.url)
  const path = incoming.pathname.slice('/api/supabase'.length)
  if (!/^\/(auth|rest)\/v1(?:\/|$)/.test(path)) return new Response('Not found', { status: 404 })
  if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].includes(request.method)) {
    return new Response('Method not allowed', { status: 405 })
  }
  const upstream = new URL(env.VITE_SUPABASE_URL || projectUrl)
  if (upstream.protocol !== 'https:' || !upstream.hostname.endsWith('.supabase.co')) {
    return Response.json({ message: '数据服务配置错误，请联系管理员。' }, { status: 503 })
  }
  // Assign the path rather than resolving it as a URL: //host cannot change origin.
  upstream.pathname = path
  upstream.search = incoming.search
  const headers = new Headers(request.headers)
  for (const name of ['host', 'cookie', 'cf-access-jwt-assertion', 'connection']) headers.delete(name)
  headers.set('Cache-Control', 'no-store')
  const ip = request.headers.get('cf-connecting-ip')
  headers.delete('x-forwarded-for')
  if (ip) headers.set('x-forwarded-for', ip)
  try {
    const forwarded = new Request(upstream, request)
    const response = await fetch(new Request(forwarded, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(25_000),
    }))
    const responseHeaders = new Headers(response.headers)
    responseHeaders.set('Cache-Control', 'no-store, private')
    responseHeaders.delete('set-cookie')
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders })
  } catch {
    return Response.json({ message: '数据服务连接暂不可用，请稍后重试。' }, {
      status: 502, headers: { 'Cache-Control': 'no-store' },
    })
  }
}
