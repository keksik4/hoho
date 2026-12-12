import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const local = {
  host: '127.0.0.1',
  port: 5173,
  strictPort: true,
  // Keep the browser's Host intact so the API can validate the original Origin.
  proxy: { '/mcp': { target: 'http://127.0.0.1:3217', changeOrigin: false }, '/api': { target: 'http://127.0.0.1:3217', changeOrigin: false } },
}

export default defineConfig({
  plugins: [react()],
  server: local,
  preview: local,
})
