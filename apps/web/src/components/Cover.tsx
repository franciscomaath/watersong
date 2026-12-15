import { coverSrc } from '../lib/format'
import { Icon } from './Icons'

type Props = { coverUrl: string | null; size: 96 | 300 | 600; className?: string; hero?: boolean }

/** Capa quadrada com fallback quando o álbum não tem imagem. `hero` marca o destino da View Transition. */
export function Cover({ coverUrl, size, className = '', hero }: Props) {
  const src = coverSrc(coverUrl, size)
  return (
    <div data-cover="" data-hero={hero ? '' : undefined} className={`relative aspect-square shrink-0 overflow-hidden bg-raised ${className}`}>
      {src ? (
        <img src={src} alt="" loading="lazy" className="block h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted"><Icon name="music" className="!h-1/3 !w-1/3" /></div>
      )}
    </div>
  )
}
