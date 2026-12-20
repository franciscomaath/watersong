import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { albumQuery, useDiscoverHome, useMe, useAlbums, useArtists, usePlaylists, useRecentPlays, useFavorites } from '../api/queries'
import { AlbumCard, ArtistCard, PlaylistCard, PlaylistMosaic } from '../components/Cards'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icons'
import { playable, UNAVAILABLE_COPY } from '../lib/unavailable'
import { ScanPanel } from '../components/ScanPanel'
import { TLink } from '../components/TLink'
import { PALETTE } from '../lib/palette'
import { usePlayer, type RadioFilter } from '../player/store'
import type { AlbumSummaryDto } from '../api/types'

/** "Anos 60" até "Anos 90", depois "2000s", "2010s", "2020s". */
function decadeLabel(d: number) {
  return d >= 2000 ? `${d}s` : `Anos ${String(d).slice(-2)}`
}

function MixCard({ title, sub, albums, onPlay, busy }: { title: string; sub: string; albums: AlbumSummaryDto[]; onPlay: () => void; busy: boolean }) {
  const urls = albums.map((a) => a.coverUrl).filter((u): u is string => !!u)
  return (
    <div className="card rise">
      <button type="button" disabled={busy} aria-label={`Tocar rádio: ${title}`} onClick={onPlay} className="block w-full min-w-0 text-left">
        <PlaylistMosaic urls={urls} className="cd-cv w-full rounded-lg" />
        <span className="mt-2 block truncate font-bold">{title}</span>
        <span className="block truncate text-sm text-muted">{sub}</span>
      </button>
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

const H2 = ({ children, id }: { children: string; id: string }) => <h2 id={id} className="mb-3 text-xl font-extrabold tracking-tight">{children}</h2>

export default function Home() {
  const { data: me } = useMe()
  const recent = useRecentPlays(20)
  const albums = useAlbums('recent', 12)
  const artists = useArtists()
  const playlists = usePlaylists()
  const favs = useFavorites()
  const playQueue = usePlayer((s) => s.playQueue)
  const startRadio = usePlayer((s) => s.startRadio)
  const discover = useDiscoverHome()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [radioMsg, setRadioMsg] = useState<string | null>(null)
  const radio = (f: Partial<RadioFilter> = {}) => {
    setBusy(true)
    setRadioMsg(null)
    startRadio(f)
      .then((ok) => ok || setRadioMsg('Não encontrei músicas para essa seleção.'))
      .catch(() => setRadioMsg('Não foi possível iniciar agora. Tente de novo.'))
      .finally(() => setBusy(false))
  }
  const d = discover.data
  const featured = d?.featured ?? null
  const playAlbum = (id: number) => void qc.fetchQuery(albumQuery(id)).then((a) => playQueue(a.tracks, 0, 'album'))
  const recents = recent.data ?? []
  const tracks = playable(recents)
  const heroItem = recents[0]
  const hero = heroItem?.track ?? null
  const [h1, h2] = PALETTE

  return (
    <div className="flex flex-col gap-9 px-4 pb-8 desk:px-6">
      <header className="rise">
        <p className="text-sm text-muted">{greeting()}</p>
        <h1 className="text-3xl font-extrabold tracking-tight desk:text-4xl">{me?.displayName ?? ''}</h1>
      </header>

      {albums.isSuccess && albums.data.items.length > 0 && (
        <div>
          <button type="button" disabled={busy} onClick={() => radio()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-water px-5 font-bold text-on-water disabled:opacity-60">
            <Icon name="shuf" />Tocar tudo no aleatório
          </button>
          {radioMsg && <p role="status" className="mt-2 text-sm text-muted">{radioMsg}</p>}
        </div>
      )}

      {featured && recents.length === 0 && recent.isSuccess && (
        <section aria-labelledby="start-h">
          <H2 id="start-h">Comece por aqui</H2>
          <div className="relative overflow-hidden rounded-2xl" style={{ '--h1': h1, '--h2': h2, background: 'linear-gradient(120deg, color-mix(in srgb, var(--h1) 70%, var(--s2)), var(--s2))' } as React.CSSProperties}>
            <div className="hero-glow" aria-hidden="true" />
            <button type="button" aria-label={`Comece por aqui: tocar ${featured.title}`} onClick={() => playAlbum(featured.id)} className="relative flex w-full items-center gap-5 p-4 text-left desk:p-6">
              <Cover hero coverUrl={featured.coverUrl} size={300} className="h-24 w-24 rounded-xl shadow-2xl desk:h-40 desk:w-40" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-2xl font-extrabold tracking-tight desk:text-4xl">{featured.title}</span>
                <span className="block truncate text-muted">{featured.artist.name}{featured.year ? ` · ${featured.year}` : ''}</span>
              </span>
              <span aria-hidden="true" className="play-big shrink-0 bg-water text-on-water"><Icon name="play" /></span>
            </button>
          </div>
        </section>
      )}

      {heroItem && !hero && (
        <section aria-labelledby="continue-h">
          <H2 id="continue-h">Continuar ouvindo</H2>
          <div className="flex items-center gap-4 rounded-2xl bg-raised p-4">
            <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-panel text-muted"><Icon name="cloudOff" /></span>
            <span className="min-w-0"><span className="block truncate text-xl font-extrabold">{heroItem.title}</span><span className="block truncate text-muted">{heroItem.artistName} · {UNAVAILABLE_COPY}</span></span>
          </div>
        </section>
      )}

      {hero && (
        <section aria-labelledby="continue-h">
          <H2 id="continue-h">Continuar ouvindo</H2>
          <div className="relative overflow-hidden rounded-2xl" style={{ '--h1': h1, '--h2': h2, background: 'linear-gradient(120deg, color-mix(in srgb, var(--h1) 70%, var(--s2)), var(--s2))' } as React.CSSProperties}>
            <div className="hero-glow" aria-hidden="true" />
            <button type="button" aria-label={`Continuar ouvindo: tocar ${hero.title}`} onClick={() => playQueue(tracks, tracks.indexOf(hero), 'queue')} className="relative flex w-full items-center gap-5 p-4 text-left desk:p-6">
              <Cover hero coverUrl={hero.coverUrl} size={300} className="h-24 w-24 rounded-xl shadow-2xl desk:h-40 desk:w-40" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-2xl font-extrabold tracking-tight desk:text-4xl">{hero.title}</span>
                <span className="block truncate text-muted">{hero.artist.name} · {hero.album.title}</span>
              </span>
              <span aria-hidden="true" className="play-big shrink-0 bg-water text-on-water"><Icon name="play" /></span>
            </button>
          </div>
        </section>
      )}

      {(favs.data?.length || recents.length > 1) && (
        <section aria-label="Acesso rápido">
          <ul className="grid grid-cols-1 gap-2.5 min-[600px]:grid-cols-2 desk:grid-cols-3">
            <li>
              <TLink to="/favorites" className="flex min-h-14 items-center gap-3 overflow-hidden rounded-lg bg-raised pr-3 font-bold hover:bg-hover">
                <span className="flex h-14 w-14 items-center justify-center bg-gradient-to-br from-[var(--heart)] to-[var(--acc)] text-white"><Icon name="heart" /></span>Favoritos
              </TLink>
            </li>
            {recents.slice(1, 6).map((r) => (
              <li key={r.trackKey}>
                {r.available && r.track ? (
                  <button type="button" onClick={() => playQueue(tracks, tracks.indexOf(r.track!), 'queue')} className="flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-lg bg-raised pr-3 text-left font-bold hover:bg-hover">
                    <Cover coverUrl={r.track.coverUrl} size={96} className="h-14 w-14" /><span className="truncate">{r.title}</span>
                  </button>
                ) : (
                  <div className="flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-lg bg-raised pr-3 text-left">
                    <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center bg-panel text-muted"><Icon name="cloudOff" /></span>
                    <span className="min-w-0"><span className="block truncate font-bold text-muted">{r.title}</span><span className="block truncate text-xs text-muted">{UNAVAILABLE_COPY}</span></span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {featured && recents.length > 0 && (
        <section aria-labelledby="day-h">
          <H2 id="day-h">Álbum do dia</H2>
          <div className="row"><AlbumCard album={featured} /></div>
        </section>
      )}

      {d && d.genres.length > 0 && (
        <section aria-labelledby="gen-h">
          <H2 id="gen-h">Por gênero</H2>
          <div className="row">{d.genres.map((g) => <MixCard key={g.name} title={g.name} sub={`${g.trackCount} faixas`} albums={g.albums} busy={busy} onPlay={() => radio({ genre: g.name })} />)}</div>
        </section>
      )}

      {d && d.decades.length > 0 && (
        <section aria-labelledby="dec-h">
          <H2 id="dec-h">Por década</H2>
          <div className="row">{d.decades.map((x) => <MixCard key={x.decade} title={decadeLabel(x.decade)} sub={`${x.trackCount} faixas`} albums={x.albums} busy={busy} onPlay={() => radio({ decade: x.decade })} />)}</div>
        </section>
      )}

      {d && d.rediscover.length > 0 && (
        <section aria-labelledby="red-h">
          <H2 id="red-h">Redescubra</H2>
          <div className="row">{d.rediscover.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
        </section>
      )}

      {albums.data && albums.data.items.length > 0 && (
        <section aria-labelledby="al-h">
          <H2 id="al-h">Adicionados recentemente</H2>
          <div className="row">{albums.data.items.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
        </section>
      )}

      {playlists.data && playlists.data.length > 0 && (
        <section aria-labelledby="pl-h">
          <H2 id="pl-h">Suas playlists</H2>
          <div className="row">{playlists.data.slice(0, 12).map((p) => <PlaylistCard key={p.id} playlist={p} />)}</div>
        </section>
      )}

      {artists.data && artists.data.items.length > 0 && (
        <section aria-labelledby="ar-h">
          <H2 id="ar-h">Artistas</H2>
          <div className="row">{artists.data.items.slice(0, 12).map((a) => <ArtistCard key={a.id} artist={a} />)}</div>
        </section>
      )}

      {albums.isSuccess && albums.data.items.length === 0 && <section aria-label="Biblioteca vazia" className="flex flex-col gap-2"><p className="text-muted">A biblioteca está vazia. Adicione sua pasta de músicas em Configurações e leia a biblioteca.</p><ScanPanel /></section>}
      {albums.isError && <p role="alert" className="text-red-400">Não foi possível carregar a biblioteca.</p>}
    </div>
  )
}
