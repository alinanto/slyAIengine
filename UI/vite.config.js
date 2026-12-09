import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // URL prefix the app is served under, e.g. BASE_PATH=/scotland-yard/ npm run build
  base: process.env.BASE_PATH || '/',
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    // `npm run server` in another terminal for online games
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
})
