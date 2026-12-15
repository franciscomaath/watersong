import type { ReactNode, SVGProps } from 'react'

function Svg({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...p}
    >
      {children}
    </svg>
  )
}
type P = SVGProps<SVGSVGElement>

export const PlayIcon = (p: P) => <Svg {...p}><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" /></Svg>
export const PauseIcon = (p: P) => <Svg {...p}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></Svg>
export const NextIcon = (p: P) => <Svg {...p}><path d="M6 6.2v11.6a1 1 0 0 0 1.55.83l8.7-5.8a1 1 0 0 0 0-1.66l-8.7-5.8A1 1 0 0 0 6 6.2ZM17 6h2v12h-2z" /></Svg>
export const PrevIcon = (p: P) => <Svg {...p}><path d="M18 6.2v11.6a1 1 0 0 1-1.55.83l-8.7-5.8a1 1 0 0 1 0-1.66l8.7-5.8A1 1 0 0 1 18 6.2ZM5 6h2v12H5z" /></Svg>
export const HomeIcon = (p: P) => <Svg {...p}><path d="M12 3 3 10.5V21h6v-6h6v6h6V10.5L12 3Z" /></Svg>
export const SearchIcon = (p: P) => <Svg {...p}><path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.05l4.74 4.74-1.41 1.41-4.74-4.74A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" /></Svg>
export const LibraryIcon = (p: P) => <Svg {...p}><path d="M4 4h2v16H4zM8 4h2v16H8zM12.6 5.1l1.9-.5 4.6 15.3-1.9.5z" /></Svg>
export const ShuffleIcon = (p: P) => <Svg {...p}><path d="M17 3h4v4l-1.5-1.5-4.6 4.6-1.4-1.4 4.6-4.6L17 3ZM3 6h4.2c1 0 1.9.5 2.5 1.3l6.9 9.2c.2.3.6.5 1 .5h1.9l-1.5-1.5 1.4-1.4L21 17l-3.6 3.6-1.4-1.4 1.5-1.5h-1.9c-1.3 0-2.5-.6-3.2-1.6L7.5 8.9c-.2-.3-.6-.5-1-.5H3V6Zm0 10.6h3.5c.4 0 .8-.2 1-.5l.9-1.2 1.6 1.2-.9 1.2c-.8 1-1.9 1.5-3.2 1.5H3v-2.2Z" /></Svg>
export const RepeatIcon = (p: P) => <Svg {...p}><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7Zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4Z" /></Svg>
export const VolumeIcon = (p: P) => <Svg {...p}><path d="M3 9v6h4l5 4V5L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Z" /></Svg>
export const MusicIcon = (p: P) => <Svg {...p}><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6Z" /></Svg>
export const SunIcon = (p: P) => <Svg {...p}><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm-1-5h2v3h-2V2Zm0 17h2v3h-2v-3ZM2 11h3v2H2v-2Zm17 0h3v2h-3v-2ZM4.9 6.3l1.4-1.4 2.1 2.1L7 8.4 4.9 6.3Zm10.7 10.7 1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1ZM4.9 17.7l2.1-2.1 1.4 1.4-2.1 2.1-1.4-1.4ZM15.6 7l2.1-2.1 1.4 1.4L17 8.4 15.6 7Z" /></Svg>
export const MoonIcon = (p: P) => <Svg {...p}><path d="M20.7 14.5A8.5 8.5 0 0 1 9.5 3.3a1 1 0 0 0-1.3-1.2A10 10 0 1 0 21.9 15.8a1 1 0 0 0-1.2-1.3Z" /></Svg>
export const LogoutIcon = (p: P) => <Svg {...p}><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5v-2H6V6h4V4Zm5.6 3.6L14.2 9l2 2H9v2h7.2l-2 2 1.4 1.4L20 12l-4.4-4.4Z" /></Svg>

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="16" fill="#34d1bf" />
      <path d="M6 14c3-3 5-3 8 0s5 3 8 0 3-2 4-1M6 20c3-3 5-3 8 0s5 3 8 0 3-2 4-1" fill="none" stroke="#00231f" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
    <path d="M12 20.5s-8-4.9-8-10.7A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8c0 5.8-8 10.7-8 10.7Z" />
  </Svg>
)
export const PlusIcon = (p: P) => <Svg {...p}><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z" /></Svg>
export const QueueIcon = (p: P) => <Svg {...p}><path d="M3 6h14v2H3V6Zm0 5h14v2H3v-2Zm0 5h8v2H3v-2Zm13 0v-4h2v4h3v2h-3v1h-2v-1h-3v-2h3Z" /></Svg>
export const BackIcon = (p: P) => <Svg {...p}><path d="m15.4 5.4-6.6 6.6 6.6 6.6-1.4 1.4L6 12l8-8 1.4 1.4Z" /></Svg>
export const TrashIcon = (p: P) => <Svg {...p}><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Z" /></Svg>
export const EditIcon = (p: P) => <Svg {...p}><path d="m4 17.25 11-11L17.75 9l-11 11H4v-2.75ZM18.7 8.05l-2.75-2.75 1.3-1.3a1 1 0 0 1 1.4 0l1.35 1.35a1 1 0 0 1 0 1.4l-1.3 1.3Z" /></Svg>
