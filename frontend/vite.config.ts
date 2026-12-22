import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'ACTIVITIES_')
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: env.ACTIVITIES_API_TARGET || 'http://127.0.0.1:3300',
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
