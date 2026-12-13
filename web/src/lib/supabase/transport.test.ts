import { describe, expect, it, vi } from 'vitest'
import { createSupabaseFetch } from './transport'

describe('same-origin Supabase transport', () => {
  it('preserves auth credentials, query, method and signal without retrying a single-use request', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'))
    const signal = new AbortController().signal
    const options = { method: 'POST', headers: { apikey: 'public-key', Authorization: 'Bearer user-token' }, body: '{"captcha":"fresh"}', signal }
    await createSupabaseFetch('https://project.supabase.co', 'https://site.example', send)(
      'https://project.supabase.co/auth/v1/token?grant_type=password', options,
    )
    expect(send).toHaveBeenCalledExactlyOnceWith('https://site.example/api/supabase/auth/v1/token?grant_type=password', options)
  })
  it('keeps local development and unrelated destinations unchanged', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'))
    const url = 'https://project.supabase.co/rest/v1/devices?select=id'
    await createSupabaseFetch('https://project.supabase.co', undefined, send)(url)
    expect(send).toHaveBeenLastCalledWith(url, undefined)
    await createSupabaseFetch('https://project.supabase.co', 'https://site.example', send)('https://other.example/rest/v1/devices')
    expect(send).toHaveBeenLastCalledWith('https://other.example/rest/v1/devices', undefined)
  })
})
