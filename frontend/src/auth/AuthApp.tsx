import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from '../App'
import { useAuth } from './auth-context'
import { AuthPage } from './AuthPage'
import './auth.css'

function UserApp() {
  const { client } = useAuth()
  const [queries] = useState(() => new QueryClient())
  const [logoutError, setLogoutError] = useState('')
  useEffect(() => () => { queries.clear() }, [queries])
  return <QueryClientProvider client={queries}>
    <App logoutError={logoutError} onLogout={async () => {
      setLogoutError('')
      try {
        const result = await client!.auth.signOut({ scope: 'local' })
        if (result.error) setLogoutError('Could not log out. Please try again.')
      } catch { setLogoutError('Could not log out. Please try again.') }
    }} />
  </QueryClientProvider>
}

export function AuthApp() {
  const { client, session, loading, error } = useAuth()
  if (!client) return <main className="auth-page surface"><h1>FitQuest</h1><p role="alert">Authentication is not configured. Set the frontend Supabase URL and publishable key to continue.</p></main>
  if (loading) return <main className="auth-page surface"><p role="status">Restoring your session…</p></main>
  if (error) return <main className="auth-page surface"><p role="alert">{error}</p><button onClick={() => window.location.reload()}>Try again</button></main>
  return <Routes>
    <Route path="/login" element={<AuthPage key="login" />} />
    <Route path="/signup" element={<AuthPage key="signup" signup />} />
    <Route path="/*" element={session ? <UserApp key={session.user.id} /> : <Navigate to="/login" replace />} />
  </Routes>
}
