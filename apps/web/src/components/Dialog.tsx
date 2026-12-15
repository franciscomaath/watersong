import { useEffect, useId, useRef, type ReactNode } from 'react'

/** Janela modal simples (usa <dialog> nativo: foco preso e Esc fecham sozinhos). */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-panel p-4 text-fg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
      <button type="button" className="mt-3 h-11 w-full rounded-full bg-raised font-medium" onClick={onClose}>Fechar</button>
    </dialog>
  )
}
