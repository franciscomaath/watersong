import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { setUnauthorizedHandler } from './api/client'
import { clearSession, useMe, useSetupState } from './api/queries'
import { Layout } from './components/Layout'
import Album from './pages/Album'
import Artist from './pages/Artist'
import Favorites from './pages/Favorites'
import Home from './pages/Home'
import Library from './pages/Library'
import NowPlaying from './pages/NowPlaying'
import Playlist from './pages/Playlist'
import Search from './pages/Search'
import Login from './pages/Login'
import Placeholder from './pages/Placeholder'
import Settings from './pages/Settings'
import Setup from './pages/Setup'
import { useWizard } from './lib/wizard'
import { usePlayer } from './player/store'

export default function App() {
  const setup = useSetupState()
  const wizardActive = useWizard((w) => w.active)
  const me = useMe()

  useEffect(() => {
    // 401 em qualquer chamada: para o áudio e volta para o login.
    setUnauthorizedHandler(() => {
      usePlayer.getState().stop()
      clearSession()
    })
  }, [])

  if (setup.isPending) return <p className="p-6 text-muted" role="status">Carregando…</p>
  if (setup.isError) return <p className="p-6 text-red-400" role="alert">Não foi possível falar com o servidor.</p>
  // Primeira execução (só no próprio PC): assistente; fica na tela até o usuário concluir.
  if (wizardActive || (!setup.data.remote && !setup.data.state.completed)) return <Setup />

  if (me.isPending) return <p className="p-6 text-muted" role="status">Carregando…</p>
  if (me.isError) return <p className="p-6 text-red-400" role="alert">Não foi possível falar com o servidor.</p>
  if (!me.data) return <Login local={!setup.data.remote} />

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<Search />} />
          <Route path="library" element={<Library />} />
          <Route path="album/:id" element={<Album />} />
          <Route path="artist/:id" element={<Artist />} />
          <Route path="playlist/:id" element={<Playlist />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="settings" element={<Settings />} />
          <Route path="now-playing" element={<NowPlaying />} />
          <Route path="*" element={<Placeholder title="Não encontrado" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
