import { rmSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// O service worker do MSW fica em public/ só para o dev; nunca vai para o build.
function dropMockWorker(): Plugin {
  return {
    name: 'drop-mock-worker',
    apply: 'build',
    closeBundle() {
      rmSync('dist/mockServiceWorker.js', { force: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      tailwindcss(),
      dropMockWorker(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: false, // usa public/manifest.webmanifest
        workbox: {
          // Só o app shell. Nunca cachear /api (stream, capas, dados): Range e sessão quebram.
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [],
        },
      }),
    ],
    server: {
      // Permite servir o dev server via `tailscale serve` (uma única origem HTTPS)
      host: true,
      allowedHosts: ['.ts.net'],
      proxy: {
        // Alvo configurável para rodar outra instância da API em outra porta
        '/api': env.VITE_API_PROXY || 'http://localhost:8080',
      },
    },
  }
})
