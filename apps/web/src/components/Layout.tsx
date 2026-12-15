import type { ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router'
import { logout, useMe } from '../api/queries'
import { toggleTheme, useTheme } from '../lib/theme'
import { stopPlayerForLogout } from '../player/session'
import { HomeIcon, LibraryIcon, LogoutIcon, Logo, MoonIcon, SearchIcon, SunIcon } from './Icons'
import { MiniPlayer } from './MiniPlayer'
import { PlayerBar } from './PlayerBar'

const NAV: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/', label: 'Início', icon: <HomeIcon /> },
  { to: '/search', label: 'Buscar', icon: <SearchIcon /> },
  { to: '/library', label: 'Biblioteca', icon: <LibraryIcon /> },
]

function ThemeButton({ className = '' }: { className?: string }) {
  const theme = useTheme()
  return (
    <button type="button" aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} className={`flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-raised ${className}`} onClick={toggleTheme}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

function LogoutButton() {
  return (
    <button type="button" aria-label="Sair" className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-raised" onClick={() => { stopPlayerForLogout(); void logout() }}>
      <LogoutIcon />
    </button>
  )
}

export function Layout() {
  const { data: me } = useMe()
  return (
    <div className="flex h-full flex-col desk:grid desk:grid-cols-[240px_1fr] desk:grid-rows-[1fr_auto]">
      <aside className="hidden flex-col gap-2 bg-ink p-3 desk:flex">
        <div className="flex items-center gap-2 px-2 py-3">
          <Logo />
          <span className="text-lg font-bold">Watersong</span>
        </div>
        <nav aria-label="Principal" className="flex flex-col rounded-xl bg-panel p-2">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium ${isActive ? 'text-accent' : 'text-muted hover:text-fg'}`}>
              {n.icon}
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center justify-between rounded-xl bg-panel p-2 pl-4">
          <span className="truncate text-sm text-muted">{me?.displayName}</span>
          <div className="flex">
            <ThemeButton />
            <LogoutButton />
          </div>
        </div>
      </aside>

      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden desk:m-2 desk:ml-0 desk:rounded-xl desk:bg-panel">
        <div className="flex items-center justify-between px-4 pt-3 desk:hidden">
          <span className="flex items-center gap-2 font-bold"><Logo size={24} />Watersong</span>
          <div className="flex"><ThemeButton /><LogoutButton /></div>
        </div>
        <Outlet />
      </main>

      <div className="desk:col-span-2">
        <PlayerBar />
        <MiniPlayer />
        <nav aria-label="Principal" className="flex border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] desk:hidden">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive ? 'text-accent' : 'text-muted'}`}>
              {n.icon}
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
