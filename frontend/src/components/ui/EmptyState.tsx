import type { ReactNode } from 'react'

type EmptyStateProps = {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
}

/**
 * Explique pourquoi une zone ne contient pas encore de résultats.
 * Ajoute une icône ou conserve le motif d'arche, puis propose une action utile.
 */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <section className={`ui-empty-state ${className}`.trim()}>
      <div
        className={`ui-empty-state__visual${icon ? ' ui-empty-state__visual--icon' : ''}`}
        aria-hidden="true"
      >
        {icon}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action && <div className="ui-empty-state__action">{action}</div>}
    </section>
  )
}
