import { createClient } from '@supabase/supabase-js'

export function createAuthClient(url?: string, publishableKey?: string) {
  if (!url || !publishableKey) return null
  return createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
}
