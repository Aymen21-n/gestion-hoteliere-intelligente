import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, PageHeader, Select, StatCard } from '@/components/ui'
import { useKpiDistribution, useKpiSummary, useKpiTimeSeries } from '@/hooks/useKpis'
import { useRoomTypes } from '@/hooks/useRooms'
import { formatDashboardCategory } from './dashboardLabels'

type DistributionKey = 'byChannel' | 'bySegment' | 'byRoomType'

const periodOptions = [
  { value: 7, label: '7 derniers jours' },
  { value: 30, label: '30 derniers jours' },
  { value: 90, label: '90 derniers jours' },
  { value: 365, label: '12 derniers mois' },
]

const distributionOptions: { value: DistributionKey; label: string }[] = [
  { value: 'byChannel', label: 'Canal' },
  { value: 'bySegment', label: 'Segment' },
  { value: 'byRoomType', label: 'Type de chambre' },
]

const chartColors = [
  'var(--color-primary)',
  'var(--color-accent)',
  'var(--color-success)',
  'var(--color-info)',
  'var(--color-warning)',
  'var(--color-danger)',
]

const currencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const adrFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const numberFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})

function toDateString(date: Date) {
  return date.toISOString().slice(0, 10)
}

function getDateRanges(days: number) {
  const today = new Date()
  const end = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - days + 1)
  const previousEnd = new Date(start)
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1)
  const previousStart = new Date(previousEnd)
  previousStart.setUTCDate(previousStart.getUTCDate() - days + 1)

  return {
    from: toDateString(start),
    to: toDateString(end),
    previousFrom: toDateString(previousStart),
    previousTo: toDateString(previousEnd),
  }
}

function percentage(value: number) {
  return value >= 0 && value <= 1 ? value * 100 : value
}

function percentageFormatter(value: number) {
  return `${numberFormatter.format(percentage(value))} %`
}

function sharePercentage(value: number, total: number) {
  return `${numberFormatter.format((value / total) * 100)} %`
}

function getChange(current?: number, previous?: number, isRate = false) {
  if (current === undefined || previous === undefined) return null
  const currentValue = isRate ? percentage(current) : current
  const previousValue = isRate ? percentage(previous) : previous
  const difference = currentValue - previousValue

  if (isRate) {
    return `${difference > 0 ? '+' : ''}${numberFormatter.format(difference)} pt`
  }
  if (previousValue === 0) return currentValue === 0 ? '0 %' : 'Nouveau'
  const relativeChange = (difference / Math.abs(previousValue)) * 100
  return `${relativeChange > 0 ? '+' : ''}${numberFormatter.format(relativeChange)} %`
}

function formatError(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

function useAnimatedNumber(value: number | undefined) {
  const [animatedValue, setAnimatedValue] = useState(0)

  useEffect(() => {
    if (value === undefined) {
      setAnimatedValue(0)
      return
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimatedValue(value)
      return
    }

    let frame = 0
    const startedAt = performance.now()
    const duration = 850
    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1)
      const easedProgress = 1 - (1 - progress) ** 3
      setAnimatedValue(value * easedProgress)
      if (progress < 1) frame = requestAnimationFrame(animate)
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return value === undefined ? undefined : animatedValue
}

function AnimatedStatValue({
  value,
  formatter,
}: {
  value?: number
  formatter: (value: number) => string
}) {
  const animatedValue = useAnimatedNumber(value)
  return <>{animatedValue === undefined ? '—' : formatter(animatedValue)}</>
}

function ComparisonDetail({
  current,
  previous,
  isRate = false,
  isLoading,
  error,
}: {
  current?: number
  previous?: number
  isRate?: boolean
  isLoading: boolean
  error?: unknown
}) {
  const change = getChange(current, previous, isRate)
  if (isLoading) return <span>Comparaison en cours…</span>
  if (error) return <span>Comparaison indisponible : {formatError(error)}</span>
  if (change === null) return <span>Comparaison indisponible</span>

  return (
    <span>
      {change} vs période précédente
    </span>
  )
}

function formatDateLabel(value: string | number, month: 'long' | 'short' = 'long') {
  return new Date(String(value)).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month,
    year: month === 'long' ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
}

function ChartMessage({ message, error }: { message: string; error?: unknown }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-2 text-center">
      <p className={error ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-muted)]'}>
        {error ? formatError(error) : message}
      </p>
    </div>
  )
}

function ChartTooltip({ currency = false, rate = false }: { currency?: boolean; rate?: boolean }) {
  return (
    <Tooltip
      contentStyle={{
        borderColor: 'var(--color-border)',
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-text)',
        boxShadow: 'var(--shadow-soft)',
      }}
      formatter={(value) => {
        const numericValue = Number(value)
        const formatted = currency
          ? currencyFormatter.format(numericValue)
          : rate
            ? percentageFormatter(numericValue)
            : numberFormatter.format(numericValue)
        return [formatted, '']
      }}
      labelFormatter={(label) => formatDateLabel(String(label))}
    />
  )
}

function ChartCard({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <Card as="section" className="min-w-0">
      <div className="mb-5 flex min-h-24 flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="mb-1 text-lg">{title}</h2>
          <p className="mb-0 text-sm text-[var(--color-text-muted)]">{description}</p>
        </div>
        {actions}
      </div>
      {children}
    </Card>
  )
}

function ChartLoading() {
  return (
    <div
      className="flex h-64 flex-col justify-center gap-4"
      role="status"
      aria-label="Chargement du graphique"
    >
      {['w-full', 'w-4/5', 'w-3/5', 'w-4/5', 'w-2/3'].map((width, index) => (
        <span
          key={`${width}-${index}`}
          className={`ui-skeleton ${width}`}
        />
      ))}
    </div>
  )
}

function DashboardChart({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean
  error?: unknown
  empty: boolean
  children: ReactNode
}) {
  if (loading) return <ChartLoading />
  if (error) return <ChartMessage message="" error={error} />
  if (empty) return <ChartMessage message="Aucune donnée pour cette période." />
  return <div className="h-64 w-full">{children}</div>
}

export default function DashboardPage() {
  const [periodDays, setPeriodDays] = useState(30)
  const [roomType, setRoomType] = useState('')
  const [distributionType, setDistributionType] = useState<DistributionKey>('byChannel')
  const ranges = useMemo(() => getDateRanges(periodDays), [periodDays])
  const granularity = periodDays <= 30 ? 'DAY' : periodDays <= 90 ? 'WEEK' : 'MONTH'
  const cancellationGranularity = granularity === 'DAY' ? 'WEEK' : granularity

  const summaryQuery = useKpiSummary(ranges.from, ranges.to)
  const previousSummaryQuery = useKpiSummary(ranges.previousFrom, ranges.previousTo)
  const occupancyQuery = useKpiTimeSeries(
    'OCCUPANCY_RATE',
    ranges.from,
    ranges.to,
    granularity,
    roomType ? Number(roomType) : undefined,
  )
  const revenueQuery = useKpiTimeSeries(
    'REVENUE',
    ranges.from,
    ranges.to,
    granularity,
    roomType ? Number(roomType) : undefined,
  )
  const cancellationQuery = useKpiTimeSeries(
    'CANCELLATION_RATE',
    ranges.from,
    ranges.to,
    cancellationGranularity,
    roomType ? Number(roomType) : undefined,
  )
  const distributionQuery = useKpiDistribution(ranges.from, ranges.to)
  const roomTypesQuery = useRoomTypes()

  const occupancy = summaryQuery.data?.occupancyRate
  const revenue = summaryQuery.data?.revenue
  const adr = summaryQuery.data?.adr
  const cancellationRate = summaryQuery.data?.cancellationRate

  const stats: {
    label: string
    value?: number
    formatter: (value: number) => string
    previous?: number
    isRate?: boolean
  }[] = [
    {
      label: "Taux d'occupation",
      value: occupancy,
      formatter: percentageFormatter,
      previous: previousSummaryQuery.data?.occupancyRate,
      isRate: true,
    },
    {
      label: 'Revenu',
      value: revenue,
      formatter: (value) => currencyFormatter.format(value),
      previous: previousSummaryQuery.data?.revenue,
    },
    {
      label: 'ADR',
      value: adr,
      formatter: (value) => adrFormatter.format(value),
      previous: previousSummaryQuery.data?.adr,
    },
    {
      label: "Taux d'annulation",
      value: cancellationRate,
      formatter: percentageFormatter,
      previous: previousSummaryQuery.data?.cancellationRate,
      isRate: true,
    },
  ]

  const occupancyPoints = occupancyQuery.data ?? []
  const revenuePoints = revenueQuery.data ?? []
  const cancellationPoints = cancellationQuery.data ?? []
  const distributionData = distributionQuery.data?.[distributionType] ?? {}
  const distributionEntries = Object.entries(distributionData)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([name, value]) => ({ name, value }))
  const distributionTotal = distributionEntries.reduce((total, entry) => total + entry.value, 0)

  function chartData(points: typeof occupancyPoints) {
    return points.flatMap((point) =>
      point.date === undefined || point.value === undefined
        ? []
        : [{ date: point.date, value: point.value }],
    )
  }

  const occupancyData = chartData(occupancyPoints)
  const revenueData = chartData(revenuePoints)
  const cancellationData = chartData(cancellationPoints)

  return (
    <div>
      <PageHeader
        eyebrow="PILOTAGE DE L’HÔTEL"
        title="Vue d’ensemble"
        description="Suivez les indicateurs clés et leur évolution sur la période."
        actions={
          <div className="flex w-full flex-wrap gap-3 md:w-auto">
            <Select
              label="Période"
              name="dashboard-period"
              value={periodDays}
              onChange={(event) => setPeriodDays(Number(event.target.value))}
            >
              {periodOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
            <Select
              label="Type de chambre (séries)"
              name="dashboard-room-type"
              value={roomType}
              onChange={(event) => setRoomType(event.target.value)}
              error={roomTypesQuery.error ? formatError(roomTypesQuery.error) : undefined}
            >
              <option value="">Tous les types</option>
              {(roomTypesQuery.data ?? []).map((type) =>
                type.id === undefined ? null : (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ),
              )}
            </Select>
          </div>
        }
      />

      {summaryQuery.error ? (
        <Card className="mb-6" role="alert">
          <p className="mb-0 text-[var(--color-danger)]">{formatError(summaryQuery.error)}</p>
        </Card>
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatCard
              key={stat.label}
              label={stat.label}
              value={
                summaryQuery.isPending ? (
                  <span className="ui-skeleton" aria-label="Chargement" />
                ) : (
                  <AnimatedStatValue value={stat.value} formatter={stat.formatter} />
                )
              }
              detail={
                summaryQuery.isPending ? (
                  <span className="ui-skeleton" aria-label="Chargement de la comparaison" />
                ) : (
                  <ComparisonDetail
                    current={stat.value}
                    previous={stat.previous}
                    isRate={stat.isRate}
                    isLoading={previousSummaryQuery.isPending}
                    error={previousSummaryQuery.error}
                  />
                )
              }
            />
          ))}
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Occupation" description="Évolution du taux d’occupation">
          <DashboardChart
            loading={occupancyQuery.isPending}
            error={occupancyQuery.error}
            empty={occupancyData.length === 0}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={occupancyData} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                <defs>
                  <linearGradient id="occupancy-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(value) => formatDateLabel(value, 'short')} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={percentageFormatter} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                <ChartTooltip rate />
                <Area
                  type="linear"
                  dataKey="value"
                  stroke="var(--color-accent)"
                  strokeWidth={2.5}
                  fill="url(#occupancy-fill)"
                  activeDot={{ r: 5, strokeWidth: 0 }}
                  isAnimationActive
                  animationDuration={850}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </DashboardChart>
        </ChartCard>

        <ChartCard title="Revenu" description="Revenu enregistré au fil du temps">
          <DashboardChart
            loading={revenueQuery.isPending}
            error={revenueQuery.error}
            empty={revenueData.length === 0}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(value) => formatDateLabel(value, 'short')} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(value: number) => numberFormatter.format(value)} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                <ChartTooltip currency />
                <Bar
                  dataKey="value"
                  fill="var(--color-primary)"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive
                  animationDuration={850}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </DashboardChart>
        </ChartCard>

        <ChartCard title="Annulations" description="Évolution du taux d’annulation">
          <DashboardChart
            loading={cancellationQuery.isPending}
            error={cancellationQuery.error}
            empty={cancellationData.length === 0}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={cancellationData} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(value) => formatDateLabel(value, 'short')} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={percentageFormatter} tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                <ChartTooltip rate />
                <Line
                  type="linear"
                  dataKey="value"
                  stroke="var(--color-danger)"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 0 }}
                  isAnimationActive
                  animationDuration={850}
                  animationEasing="ease-out"
                />
              </LineChart>
            </ResponsiveContainer>
          </DashboardChart>
        </ChartCard>

        <ChartCard
          title="Répartition des réservations"
          description="Part des réservations selon le critère choisi"
          actions={
            <Select
              label="Répartition"
              name="dashboard-distribution"
              value={distributionType}
              onChange={(event) => setDistributionType(event.target.value as DistributionKey)}
            >
              {distributionOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          }
        >
          <DashboardChart
            loading={distributionQuery.isPending}
            error={distributionQuery.error}
            empty={distributionEntries.length === 0}
          >
            <div className="grid h-full grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="relative h-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionEntries}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="58%"
                      outerRadius="82%"
                      paddingAngle={3}
                      isAnimationActive
                      animationDuration={850}
                      animationEasing="ease-out"
                    >
                      {distributionEntries.map((entry, index) => (
                        <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderColor: 'var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text)',
                        boxShadow: 'var(--shadow-soft)',
                      }}
                      formatter={(value) => [numberFormatter.format(Number(value)), 'Réservations']}
                      labelFormatter={(label) => formatDashboardCategory(String(label))}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                >
                  <strong className="text-xl text-[var(--color-text)]">
                    {summaryQuery.data?.totalReservations === undefined
                      ? '—'
                      : numberFormatter.format(summaryQuery.data.totalReservations)}
                  </strong>
                  <span className="text-xs text-[var(--color-text-muted)]">réservations</span>
                </div>
              </div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {distributionEntries.map((entry, index) => (
                  <li key={entry.name} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: chartColors[index % chartColors.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{formatDashboardCategory(entry.name)}</span>
                    </span>
                    <strong className="shrink-0">
                      {numberFormatter.format(entry.value)} ({sharePercentage(entry.value, distributionTotal)})
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          </DashboardChart>
        </ChartCard>
      </div>
    </div>
  )
}
