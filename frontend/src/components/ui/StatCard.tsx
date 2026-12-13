import type { ReactNode } from 'react'
import { Card } from './Card'

type StatCardProps = {
  label: string
  value: ReactNode
  detail?: ReactNode
  trend?: ReactNode
  icon?: ReactNode
}

export function StatCard({ label, value, detail, trend, icon }: StatCardProps) {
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
          {trend && <span className="ui-stat-card__trend">{trend}</span>}
        </div>
      )}
    </Card>
  )
}
