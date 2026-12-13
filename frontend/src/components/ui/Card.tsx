import type { HTMLAttributes } from 'react'

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'article' | 'section' | 'div'
  padding?: 'sm' | 'md' | 'lg'
}

export function Card({
  as: Component = 'div',
  padding = 'md',
  className = '',
  ...props
}: CardProps) {
  return (
    <Component
      className={`ui-card ui-card--${padding} ${className}`.trim()}
      {...props}
    />
  )
}
