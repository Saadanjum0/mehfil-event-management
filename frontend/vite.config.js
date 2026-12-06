import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Django server. Change it with:  BACKEND_URL=http://127.0.0.1:8001 npm run dev
const backend = process.env.BACKEND_URL || 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only ever talks to Vite, which forwards API calls and uploaded
    // images to Django. Same origin, so no CORS setup is needed.
    proxy: { '/api': backend, '/media': backend },
  },
})
