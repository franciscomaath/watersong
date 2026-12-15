import { Cover } from '../components/Cover'
import { BackButton } from '../components/PageHeader'
import { usePlayer } from '../player/store'

export default function Queue() {
  const queue = usePlayer((s) => s.queue)
  const order = usePlayer((s) => s.order)
  const orderPos = usePlayer((s) => s.orderPos)
  const jumpTo = usePlayer((s) => s.jumpTo)
  return (
    <div className="p-4 desk:p-6">
      <BackButton />
      <h1 className="my-4 text-3xl font-bold">Fila</h1>
      {order.length === 0 && <p className="text-muted">A fila está vazia.</p>}
      <ol>
        {order.map((qi, pos) => {
          const t = queue[qi]!
          return (
            <li key={pos}>
              <button type="button" aria-current={pos === orderPos} onClick={() => jumpTo(pos)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-raised">
                <Cover coverUrl={t.coverUrl} size={96} className="h-11 w-11 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-medium ${pos === orderPos ? 'text-accent' : ''}`}>{t.title}</span>
                  <span className="block truncate text-sm text-muted">{t.artist.name}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
