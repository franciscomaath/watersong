import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Permite servir o dev server via `tailscale serve` (uma única origem HTTPS)
    host: true,
    allowedHosts: ['.ts.net'],
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
