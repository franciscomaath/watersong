import type { ResolvedTrack } from '../api/types'

/** Texto padrão do estado "item sem arquivo neste aparelho". */
export const UNAVAILABLE_COPY = 'Não está neste aparelho'

/** Só os itens tocáveis (com faixa neste aparelho), na mesma ordem. */
export function playable<T extends ResolvedTrack>(items: T[]) {
  return items.flatMap((i) => (i.available && i.track ? [i.track] : []))
}
