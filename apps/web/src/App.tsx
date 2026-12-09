export default function App() {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 bg-ink">
      <svg
        role="img"
        aria-label="Logo do Watersong"
        viewBox="0 0 64 64"
        className="h-20 w-20"
      >
        <circle cx="32" cy="32" r="32" fill="#34d1bf" />
        <path
          d="M12 27c5-6 8-6 13 0s8 6 13 0 8-6 14 0"
          fill="none"
          stroke="#000"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M12 39c5-6 8-6 13 0s8 6 13 0 8-6 14 0"
          fill="none"
          stroke="#000"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <h1 className="text-3xl font-semibold text-water">Watersong</h1>
    </main>
  )
}
