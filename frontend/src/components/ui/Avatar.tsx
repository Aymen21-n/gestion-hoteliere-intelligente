import type { HTMLAttributes } from 'react'

type AvatarProps = HTMLAttributes<HTMLSpanElement> & {
  name?: string | null
}

export function Avatar({ name, className = '', ...props }: AvatarProps) {
  const initials = name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toLocaleUpperCase('fr')

  return (
    <span
      className={`ui-avatar ${className}`.trim()}
      aria-label={name ?? 'Utilisateur'}
      {...props}
    >
      {initials || 'U'}
    </span>
  )
}
