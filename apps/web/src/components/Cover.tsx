import { coverSrc } from '../lib/format'
import { MusicIcon } from './Icons'

type Props = { coverUrl: string | null; size: 96 | 300 | 600; className?: string }

/** Capa quadrada com fallback quando o álbum não tem imagem. */
export function Cover({ coverUrl, size, className = '' }: Props) {
  const src = coverSrc(coverUrl, size)
  return src ? (
    <img src={src} alt="" loading="lazy" className={`aspect-square bg-raised object-cover ${className}`} />
  ) : (
    <div className={`flex aspect-square items-center justify-center bg-raised text-muted ${className}`}>
      <MusicIcon width={40} height={40} />
    </div>
  )
}
