type SkeletonProps = {
  variant?: 'text' | 'circle' | 'rect'
  width?: number | string
  height?: number | string
  className?: string
}

/**
 * Réserve l'espace d'un contenu pendant son chargement.
 * Choisis text, circle ou rect et ajuste les dimensions si nécessaire.
 */
export function Skeleton({
  variant = 'text',
  width,
  height,
  className = '',
}: SkeletonProps) {
  return (
    <span
      className={`ui-skeleton ui-skeleton--${variant} ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  )
}
