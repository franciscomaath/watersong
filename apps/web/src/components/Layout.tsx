import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { logout, useMe, usePlaylists } from '../api/queries'
import { toggleTheme, useTheme } from '../lib/theme'
import { stopPlayerForLogout } from '../player/session'
import { usePlayer } from '../player/store'
import { PlaylistMosaic } from './Cards'
import { Icon, Logo, type IconName } from './Icons'
import { MiniPlayer } from './MiniPlayer'
import { PlayerBar } from './PlayerBar'
import { QueueDrawer } from './QueueDrawer'
import { TLink } from './TLink'
import { useGo } from './useGo'

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Início', icon: 'home' },
  { to: '/search', label: 'Buscar', icon: 'search' },
  { to: '/library', label: 'Sua biblioteca', icon: 'lib' },
]

function ThemeButton({ className = '' }: { className?: string }) {
  const theme = useTheme()
  return (
    <button type="button" aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} className={`ib ${className}`} onClick={(e) => toggleTheme(e.currentTarget)}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}

function SettingsLink() {
  const { data: me } = useMe()
  if (!me?.localAccess) return null // acesso de fora: sem Configurações
  return (
    <TLink to="/settings" aria-label="Configurações" className="ib">
      <Icon name="gear" />
    </TLink>
  )
}

function LogoutButton() {
  return (
    <button type="button" aria-label="Sair" className="ib" onClick={() => { stopPlayerForLogout(); void logout() }}>
      <Icon name="logout" />
    </button>
  )
}

export function Layout() {
  const { data: me } = useMe()
  const playlists = usePlaylists()
  const playing = usePlayer((s) => s.playing)
  const loc = useLocation()
  const go = useGo()
  const tab = Math.max(0, NAV.findIndex((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to))))
  const mainRef = useRef<HTMLElement>(null)
  const behindNp = loc.pathname === '/now-playing'
  const onSub = !NAV.some((n) => n.to === loc.pathname)

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [loc.pathname])

  useEffect(() => {
    document.documentElement.classList.toggle('app-playing', playing)
  }, [playing])

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3.5 rounded-[10px] px-3 font-semibold transition-colors ${isActive ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`

  return (
    <div className="flex h-full flex-col gap-2 p-0 desk:grid desk:grid-cols-[272px_1fr] desk:grid-rows-[1fr_84px] desk:p-2">
      <aside inert={behindNp} className="hidden min-h-0 flex-col gap-2 desk:flex">
        <div className="rounded-[14px] bg-panel p-3">
          <div className="flex items-center gap-2.5 px-2 py-2.5">
            <Logo />
            <span className="text-xl font-extrabold tracking-tight">Watersong</span>
          </div>
          <nav aria-label="Principal" className="flex flex-col">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={navCls}>
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="flex min-h-0 flex-1 flex-col rounded-[14px] bg-panel p-3">
          <h2 className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-muted">Playlists</h2>
          <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            <li>
              <NavLink to="/favorites" className={navCls}>
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-[var(--heart)] to-[var(--acc)] text-white"><Icon name="heart" className="!h-4 !w-4" /></span>
                Favoritos
              </NavLink>
            </li>
            {playlists.data?.map((p) => (
              <li key={p.id}>
                <NavLink to={`/playlist/${p.id}`} className={navCls}>
                  <PlaylistMosaic urls={p.coverUrls} className="h-9 w-9 rounded-md" />
                  <span className="truncate">{p.name}</span>
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            <span className="truncate pl-2 text-sm text-muted">{me?.displayName}</span>
            <div className="flex"><SettingsLink /><ThemeButton /><LogoutButton /></div>
          </div>
        </div>
      </aside>

      <main ref={mainRef} inert={behindNp} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden desk:rounded-[14px] desk:bg-panel">
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3 py-2 backdrop-blur-md [background:color-mix(in_srgb,var(--s1)_70%,transparent)] desk:px-5">
          {onSub ? (
            <button type="button" aria-label="Voltar" className="ib bg-raised/80" onClick={() => go(-1)}><Icon name="chev" className="rotate-90" /></button>
          ) : (
            <span className="flex items-center gap-2 font-extrabold desk:hidden"><Logo size={26} />Watersong</span>
          )}
          <span className="hidden desk:block" />
          <div className="flex items-center gap-1 desk:hidden"><SettingsLink /><ThemeButton /><LogoutButton /></div>
          <TLink to="/library" aria-label="Sua conta" className="hidden h-11 w-11 items-center justify-center rounded-full bg-water font-extrabold text-on-water desk:flex">
            {me?.displayName?.[0]?.toUpperCase() ?? '?'}
          </TLink>
        </div>
        <div id="view"><Outlet /></div>
      </main>

      <PlayerBar inert={behindNp} />
      <div inert={behindNp} className="desk:hidden">
        <MiniPlayer />
        <nav aria-label="Principal" className="relative flex overflow-hidden bg-panel pb-[env(safe-area-inset-bottom)]" style={{ '--t': tab } as React.CSSProperties}>
          <span className="pointer-events-none absolute left-0 top-0 h-[3px] w-1/3 transition-transform duration-500 [transform:translateX(calc(var(--t)*100%))] [transition-timing-function:var(--spring)] before:mx-auto before:block before:h-full before:w-8 before:rounded before:bg-[var(--acc)]" aria-hidden="true" />
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-fg' : 'text-muted'}`}>
              <Icon name={n.icon} />
              {n.label === 'Sua biblioteca' ? 'Biblioteca' : n.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <QueueDrawer />
    </div>
  )
}
