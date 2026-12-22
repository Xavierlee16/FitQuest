import axios from 'axios'
import type { SupabaseClient } from '@supabase/supabase-js'

// Existing feature API functions share Axios. Only our relative API URLs receive a token.
export function installApiAuth(auth: SupabaseClient['auth']) {
  const request = axios.interceptors.request.use(async config => {
    if (!config.url?.startsWith('/api/') || config.baseURL) return config
    const { data, error } = await auth.getSession()
    if (error || !data.session) throw new Error('Please log in to continue.')
    config.headers.set('Authorization', `Bearer ${data.session.access_token}`)
    return config
  })
  const response = axios.interceptors.response.use(value => value, async (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 &&
        error.config?.url?.startsWith('/api/') && !error.config.baseURL) {
      const { data } = await auth.getSession()
      // A delayed response from an old session must not log out a newer session.
      if (data.session && error.config.headers.get('Authorization') === `Bearer ${data.session.access_token}`) {
        await auth.signOut({ scope: 'local' })
      }
    }
    throw error
  })
  return () => {
    axios.interceptors.request.eject(request)
    axios.interceptors.response.eject(response)
  }
}
