import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../features/dashboard/types'
import { createSupabaseFetch } from './transport'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('缺少 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY')
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: createSupabaseFetch(
      supabaseUrl,
      import.meta.env.PROD && typeof location !== 'undefined' ? location.origin : undefined,
    ),
  },
})
