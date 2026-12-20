import type { SVGProps } from 'react'

const P = {
  play: <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" stroke="none" />,
  next: (<><path d="M5 5l10 7-10 7z" fill="currentColor" /><path d="M19 5v14" /></>),
  prev: (<><path d="M19 5 9 12l10 7z" fill="currentColor" /><path d="M5 5v14" /></>),
  shuf: (<><path d="M3 6h4l10 12h4M3 18h4l3-3.6M14 9.6 17 6h4" /><path d="m19 4 2 2-2 2M19 16l2 2-2 2" /></>),
  rep: <path d="M4 12V9a3 3 0 0 1 3-3h13l-3-3M20 12v3a3 3 0 0 1-3 3H4l3 3" />,
  heart: <path d="M12 20s-7-4.5-9-9a4.5 4.5 0 0 1 9-2 4.5 4.5 0 0 1 9 2c-2 4.5-9 9-9 9z" />,
  inf: <path d="M6 9a3 3 0 1 0 0 6c3 0 6-6 12-6a3 3 0 1 1 0 6c-6 0-9-6-12-6z" />,
  queue: <path d="M4 6h12M4 12h12M4 18h8M18 14v6l4-3z" />,
  vol: (<><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  home: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
  lib: <path d="M4 4v16M9 4v16M14 4l6 16" />,
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  chev: <path d="m6 9 6 6 6-6" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  logout: <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />,
  music: <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3M20 16a3 3 0 1 1-3-3" />,
  gear: (<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>),
  folder: <path d="M3 6h6l2 2h10v11H3z" />,
  cloudOff: (<><path d="M7 18h10a4 4 0 0 0 .8-7.9A6 6 0 0 0 6.3 9 4.5 4.5 0 0 0 7 18z" /><path d="m3 3 18 18" /></>),
} as const

export type IconName = keyof typeof P

export function Icon({ name, className = '', ...p }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg className={`ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...p}>
      {P[name]}
    </svg>
  )
}

/** Play/pause com giro; o estado vem da classe `is-playing` do ancestral. */
export function PlayPauseIcons({ playing }: { playing: boolean }) {
  return (
    <span className={`contents ${playing ? 'is-playing' : ''}`}>
      <Icon name="play" className="i-play" />
      <Icon name="pause" className="i-pause" />
    </span>
  )
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="15" fill="var(--acc)" />
      <path d="M7 13c3-4 6-4 9 0s6 4 9 0M7 19c3-4 6-4 9 0s6 4 9 0" stroke="var(--bg)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </svg>
  )
}
