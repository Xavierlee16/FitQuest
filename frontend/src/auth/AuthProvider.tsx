import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { AuthContext } from './auth-context'

export function AuthProvider({ client, children }: { client: SupabaseClient | null; children: ReactNode }) {
  const [state, setState] = useState<{ session: Session | null; loading: boolean; error: string | null }>({ session: null, loading: true, error: null })
  useEffect(() => {
    if (!client) return
    let active = true
    let version = 0
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      version++
      if (active) setState({ session, loading: false, error: null })
    })
    const initialVersion = version
    void client.auth.getSession().then(({ data, error }) => {
      if (active && version === initialVersion) setState({ session: data.session, loading: false, error: error ? 'Could not restore your session. Please try again.' : null })
    }).catch(() => {
      if (active && version === initialVersion) setState({ session: null, loading: false, error: 'Could not restore your session. Please try again.' })
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [client])
  return <AuthContext.Provider value={{ client, ...state }}>{children}</AuthContext.Provider>
}
