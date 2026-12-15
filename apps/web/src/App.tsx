import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { setUnauthorizedHandler } from './api/client'
import { clearSession, useMe } from './api/queries'
import { Layout } from './components/Layout'
import Album from './pages/Album'
import Artist from './pages/Artist'
import Favorites from './pages/Favorites'
import Home from './pages/Home'
import Library from './pages/Library'
import NowPlaying from './pages/NowPlaying'
import Playlist from './pages/Playlist'
import Queue from './pages/Queue'
import Search from './pages/Search'
import Login from './pages/Login'
import Placeholder from './pages/Placeholder'
import { usePlayer } from './player/store'

export default function App() {
  const me = useMe()

  useEffect(() => {
    // 401 em qualquer chamada: para o áudio e volta para o login.
    setUnauthorizedHandler(() => {
      usePlayer.getState().stop()
      clearSession()
    })
  }, [])

  if (me.isPending) return <p className="p-6 text-muted" role="status">Carregando…</p>
  if (me.isError) return <p className="p-6 text-red-400" role="alert">Não foi possível falar com o servidor.</p>
  if (!me.data) return <Login />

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
          <Route path="queue" element={<Queue />} />
          <Route path="now-playing" element={<NowPlaying />} />
          <Route path="*" element={<Placeholder title="Não encontrado" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
