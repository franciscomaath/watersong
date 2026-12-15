import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { useGo } from './useGo'

export function TLink({ to, onClick, ...rest }: ComponentProps<typeof Link>) {
  const go = useGo()
  return (
    <Link
      to={to}
      {...rest}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        go(to.toString(), e.currentTarget.querySelector<HTMLElement>('[data-cover]'))
      }}
    />
  )
}
