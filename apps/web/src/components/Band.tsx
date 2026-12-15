import type { ReactNode } from 'react'
import { useCoverPalette } from '../lib/palette'
import { Icon } from './Icons'

/** Faixa de cabeçalho com degradê da capa (álbum, artista, playlist). */
export function Band({ coverUrl, children }: { coverUrl: string | null; children: ReactNode }) {
  const [c1] = useCoverPalette(coverUrl)
  return (
    <div className="-mt-14 flex flex-col items-center gap-5 px-4 pb-6 pt-20 text-center desk:flex-row desk:items-end desk:gap-6 desk:px-6 desk:text-left" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${c1} 55%, var(--s1)), var(--s1))` }}>
      {children}
    </div>
  )
}

export function PlayBig({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} className="play-big h-14 w-14 bg-water text-on-water disabled:opacity-50" onClick={onClick}>
      <Icon name="play" className="!static !h-7 !w-7" />
    </button>
  )
}
