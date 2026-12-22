import { StrictMode } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AuthApp } from './auth/AuthApp'
import { AuthProvider } from './auth/AuthProvider'
import { createAuthClient } from './auth/supabase-client'
import { installApiAuth } from './auth/api-auth'

const authClient = createAuthClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
if (authClient) installApiAuth(authClient.auth)

const router = createBrowserRouter([{ path: '*', element: <AuthApp /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider client={authClient}>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
