export default function Placeholder({ title }: { title: string }) {
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">Em construção.</p>
    </div>
  )
}
