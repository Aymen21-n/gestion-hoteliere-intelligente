import type { HTMLAttributes, ReactNode } from 'react'

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'article' | 'section' | 'div'
  padding?: 'sm' | 'md' | 'lg'
  header?: ReactNode
  hoverable?: boolean
}

/**
 * Présente un contenu dans une surface avec un espacement confortable.
 * Ajoute un en-tête ou active le relief pour les cartes interactives.
 */
export function Card({
  as: Component = 'div',
  padding = 'md',
  header,
  hoverable = false,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <Component
      className={`ui-card ui-card--${padding}${hoverable ? ' ui-card--interactive' : ''} ${className}`.trim()}
      {...props}
    >
      {header && <div className="ui-card__header">{header}</div>}
      <div className="ui-card__content">{children}</div>
    </Component>
  )
}
