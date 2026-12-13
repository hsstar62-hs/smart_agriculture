/** Keep the project's Supabase URLs/storage key while routing HTTP through Pages. */
export function createSupabaseFetch(upstreamUrl: string, siteOrigin?: string, send: typeof fetch = fetch): typeof fetch {
  const upstream = new URL(upstreamUrl)
  return (input, init) => {
    if (!siteOrigin) return send(input, init)
    const source = new URL(input instanceof Request ? input.url : String(input))
    if (source.origin !== upstream.origin || !/^\/(auth|rest)\/v1(?:\/|$)/.test(source.pathname)) {
      return send(input, init)
    }
    const target = new URL('/api/supabase' + source.pathname + source.search, siteOrigin)
    return send(input instanceof Request ? new Request(target, input) : target.toString(), init)
  }
}
