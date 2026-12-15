import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import './index.css'
import { queryClient } from './api/queryClient'
import App from './App.tsx'
import { initTheme } from './lib/theme'
import { startPlayerEngine } from './player/engine'

initTheme()
startPlayerEngine()

async function enableMocks() {
  // Só no dev e só com VITE_MOCK=true: o bloco some do build de produção.
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK === 'true') {
    const { worker } = await import('./mocks/browser')
    await worker.start({ quiet: true })
  }
}

void enableMocks().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  )
})
