import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite and FastAPI run on the same computer.
const backendTarget = 'http://127.0.0.1:8001'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: {
    proxy: {
      '/auth': { target: backendTarget, changeOrigin: true },
      '/patients': { target: backendTarget, changeOrigin: true },
      '/readings': { target: backendTarget, changeOrigin: true, ws: true },
      '/activity-logs': { target: backendTarget, changeOrigin: true },
      '/notifications': { target: backendTarget, changeOrigin: true, ws: true },
      '/health': { target: backendTarget, changeOrigin: true },
    },
  },
})
