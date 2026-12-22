import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from './auth-context'

export function AuthPage({ signup = false }: { signup?: boolean }) {
  const { client, session } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  if (session) return <Navigate to="/" replace />
  return <main className="auth-page surface">
    <Link className="app-brand" to="/login">FitQuest</Link>
    <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
    <p>{signup ? 'Start your fitness journey.' : 'Log in to see your fitness journey.'}</p>
    <form onSubmit={async event => {
      event.preventDefault()
      if (!client || pending) return
      const data = new FormData(event.currentTarget)
      const email = String(data.get('email') ?? '').trim()
      const password = String(data.get('password') ?? '')
      setPending(true); setError(''); setMessage('')
      try {
        const result = signup
          ? await client.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/login` } })
          : await client.auth.signInWithPassword({ email, password })
        if (result.error) setError(result.error.message)
        else if (signup && !result.data.session) setMessage('Check your email to confirm your account, then log in.')
      } catch { setError('Could not connect. Please try again.') }
      finally { setPending(false) }
    }}>
      <label htmlFor="auth-email">Email</label>
      <input id="auth-email" name="email" type="email" autoComplete="email" required disabled={pending} />
      <label htmlFor="auth-password">Password</label>
      <input id="auth-password" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 8 : undefined} disabled={pending} />
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button type="submit" disabled={pending}>{pending ? 'Please wait…' : signup ? 'Sign Up' : 'Login'}</button>
    </form>
    <p>{signup ? 'Already have an account? ' : 'New to FitQuest? '}<Link to={signup ? '/login' : '/signup'}>{signup ? 'Login' : 'Sign Up'}</Link></p>
  </main>
}
