import type { ReactNode } from 'react'
import type { ResolvedTrack } from '../api/types'
import { formatTime } from '../lib/format'
import { UNAVAILABLE_COPY } from '../lib/unavailable'
import { Icon } from './Icons'

/**
 * Linha de um item cuja trackKey não existe neste aparelho (`available: false`, `track: null`):
 * mostra a cópia (título e artista), não toca.
 */
export function UnavailableRow({ item, extra }: { item: ResolvedTrack; extra?: ReactNode }) {
  return (
    <div className="flex items-center rounded-lg" data-unavailable="">
      <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-1">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-raised text-muted">
          <Icon name="cloudOff" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-muted">{item.title}</span>
          <span className="block truncate text-sm text-muted">
            {item.artistName}
            {item.albumTitle ? ` · ${item.albumTitle}` : ''} ·{' '}
            <span className="font-semibold">{UNAVAILABLE_COPY}</span>
          </span>
        </span>
        {item.durationMs != null && (
          <span className="hidden shrink-0 text-sm tabular-nums text-muted min-[400px]:block">{formatTime(item.durationMs / 1000)}</span>
        )}
      </div>
      {extra}
    </div>
  )
}
