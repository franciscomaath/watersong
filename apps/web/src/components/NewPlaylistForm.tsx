import { useRef, useState } from 'react'

/** Campo "nova playlist" + Criar. Nome vazio: foca o campo e explica, em vez de não fazer nada. */
export function NewPlaylistForm({ label, pending, onCreate, className = '' }: {
  label: string
  pending?: boolean
  onCreate: (name: string) => Promise<unknown> | void
  className?: string
}) {
  const [name, setName] = useState('')
  const [empty, setEmpty] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <form
      className={className}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const n = name.trim()
        if (!n) {
          setEmpty(true)
          input.current?.focus()
          return
        }
        void Promise.resolve(onCreate(n)).then(() => setName(''), () => undefined)
      }}
    >
      <div className="flex gap-2">
        <input
          ref={input}
          aria-label={label}
          aria-invalid={empty}
          aria-describedby={empty ? 'np-empty' : undefined}
          placeholder="Nova playlist"
          maxLength={100}
          value={name}
          onChange={(e) => { setName(e.target.value); setEmpty(false) }}
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3"
        />
        <button type="submit" disabled={pending} className="h-11 rounded-full bg-water px-4 font-semibold text-on-water">Criar</button>
      </div>
      {empty && <p id="np-empty" role="alert" className="mt-1 text-sm text-red-400">Digite um nome para a playlist</p>}
    </form>
  )
}
