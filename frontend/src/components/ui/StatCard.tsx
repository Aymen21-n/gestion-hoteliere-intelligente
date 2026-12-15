import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { Card } from './Card'
import type { BadgeTone } from './Badge'

type StatCardProps = {
  label: string
  value: ReactNode
  detail?: ReactNode
  trend?: ReactNode
  trendTone?: BadgeTone
  trendDirection?: 'up' | 'down' | 'neutral'
  icon?: ReactNode
}

/**
 * Met en évidence une mesure avec son libellé et son contexte.
 * Utilise la direction et le ton pour rendre une évolution immédiatement lisible.
 */
export function StatCard({
  label,
  value,
  detail,
  trend,
  trendTone = 'success',
  trendDirection,
  icon,
}: StatCardProps) {
  const TrendIcon = trendDirection === 'up'
    ? ArrowUp
    : trendDirection === 'down'
      ? ArrowDown
      : trendDirection === 'neutral'
        ? Minus
        : null

  return (
    <Card as="article" className="ui-stat-card">
      <div className="ui-stat-card__top">
        <span className="ui-stat-card__label">{label}</span>
        {icon && <span className="ui-stat-card__icon" aria-hidden="true">{icon}</span>}
      </div>
      <p className="ui-stat-card__value">{value}</p>
      {(detail || trend) && (
        <div className="ui-stat-card__footer">
          {detail && <span>{detail}</span>}
          {trend && (
            <span className={`ui-stat-card__trend ui-stat-card__trend--${trendTone}`}>
              {TrendIcon && <TrendIcon size={14} aria-hidden="true" />}
              {trend}
            </span>
          )}
        </div>
      )}
    </Card>
  )
}
