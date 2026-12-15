import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ApiRequestError } from '@/api'
import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  Slider,
  Skeleton,
  type DataTableColumn,
  chartTheme,
} from '@/components/ui'
import {
  type OccupancyForecastDay,
  useOccupancyForecast,
} from '@/hooks/useForecast'

const numberFormat = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})
const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
})
const chartDateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
})
const fullDateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
})
const integerFormat = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
})

type ForecastRow = OccupancyForecastDay & {
  risk: boolean
}

function getToday(): string {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return today.toISOString().slice(0, 10)
}

function asPercentage(value: number | undefined): number | undefined {
  if (value === undefined) return undefined
  return value >= 0 && value <= 1 ? value * 100 : value
}

function formatDate(
  value: string | undefined,
  formatter = fullDateFormat,
): string {
  if (!value) return '—'
  return formatter.format(new Date(`${value}T00:00:00`))
}

function formatError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 503) {
    return 'Le service de prévision est indisponible (HTTP 503). Réessayez plus tard.'
  }
  return error instanceof Error
    ? error.message
    : 'Impossible de charger les prévisions. Veuillez réessayer.'
}

export default function ForecastPage() {
  const [from, setFrom] = useState(getToday)
  const [riskThreshold, setRiskThreshold] = useState(80)
  const forecast = useOccupancyForecast(from, 30)

  const rows = useMemo<ForecastRow[]>(
    () =>
      (forecast.data ?? []).map((day) => ({
        ...day,
        risk:
          (asPercentage(day.expectedOccupancyRate) ?? 0) > riskThreshold,
      })),
    [forecast.data, riskThreshold],
  )
  const chartRows = rows.filter(
    (row): row is ForecastRow & { date: string } => Boolean(row.date),
  )
  const riskDaysCount = chartRows.filter((row) => row.risk).length
  const chartCapacityMax = Math.max(
    1,
    Math.ceil(
      Math.max(
        0,
        ...chartRows.map(
          (row) => row.capacity ?? row.expectedOccupiedRooms ?? 0,
        ),
      ),
    ),
  )
  const columns: DataTableColumn<ForecastRow>[] = [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (_, row) => formatDate(row.date),
    },
    {
      key: 'expectedOccupiedRooms',
      header: 'Chambres occupées prévues',
      sortable: true,
      render: (_, row) =>
        row.expectedOccupiedRooms === undefined
          ? '—'
          : numberFormat.format(row.expectedOccupiedRooms),
    },
    {
      key: 'capacity',
      header: 'Capacité',
      sortable: true,
      render: (_, row) =>
        row.capacity === undefined ? '—' : numberFormat.format(row.capacity),
    },
    {
      key: 'expectedCancellations',
      header: 'Annulations prévues',
      sortable: true,
      render: (_, row) =>
        row.expectedCancellations === undefined
          ? '—'
          : numberFormat.format(row.expectedCancellations),
    },
    {
      key: 'expectedOccupancyRate',
      header: 'Occupation',
      sortable: true,
      render: (_, row) => {
        const percentage = asPercentage(row.expectedOccupancyRate)
        return percentage === undefined
          ? '—'
          : `${numberFormat.format(percentage)} %`
      },
    },
    {
      key: 'risk',
      header: 'Risque',
      render: (_, row) =>
        row.risk ? <Badge tone="danger">Au-dessus du seuil</Badge> : '—',
    },
  ]

  return (
    <main className="space-y-6">
      <PageHeader
        eyebrow="Pilotage des risques"
        title="Prévision d’occupation"
        description="Suivez l’occupation prévue et repérez les journées qui dépassent votre seuil de risque."
        actions={
          forecast.data && (
            <Badge tone={riskDaysCount > 0 ? 'danger' : 'success'}>
              {riskDaysCount > 0
                ? `${riskDaysCount} jours à risque (> ${riskThreshold} %)`
                : `Aucun jour à risque (> ${riskThreshold} %)`}
            </Badge>
          )
        }
      />

      <Card
        as="section"
        className="grid grid-cols-1 items-end gap-5 lg:grid-cols-3"
      >
        <Input
          type="date"
          name="forecast-from"
          label="Date de départ"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          required
          hint="Les prévisions commencent à partir de cette date."
        />
        <Slider
          name="forecast-risk-threshold"
          label={`Seuil de risque : ${numberFormat.format(riskThreshold)} %`}
          min="0"
          max="100"
          step="1"
          value={riskThreshold}
          onChange={(event) => setRiskThreshold(Number(event.target.value))}
          hint="Les journées au-dessus de ce taux sont signalées comme à risque."
        />
      </Card>

      {forecast.isLoading && (
        <div
          role="status"
          aria-label="Chargement des prévisions d’occupation"
          aria-busy="true"
          className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2"
        >
          <Card className="min-h-96">
            <Skeleton className="mb-5 w-2/3" />
            <Skeleton variant="rect" className="h-72 w-full" />
          </Card>
          <Card className="min-h-96">
            <Skeleton className="mb-5 w-1/2" />
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((item) => (
                <Skeleton key={item} className="w-full" />
              ))}
            </div>
          </Card>
        </div>
      )}

      {forecast.isError && (
        <Card role="alert">
          <EmptyState
            title="Prévisions indisponibles"
            description={formatError(forecast.error)}
          />
        </Card>
      )}

      {forecast.data && forecast.data.length === 0 && (
        <Card as="section">
          <EmptyState
            title="Aucune prévision disponible"
            description="Aucune prévision d’occupation n’est disponible pour cette période."
          />
        </Card>
      )}

      {rows.length > 0 && (
        <>
          <Card as="section" className="h-full min-w-0">
            <div className="mb-5">
              <div>
                <h2 className="mb-1 text-lg">Occupation prévue sur 30 jours</h2>
                <p className="mb-0 text-sm text-[var(--color-text-muted)]">
                  Comparaison des chambres occupées prévues à la capacité de
                  l’hôtel.
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm">
                  <span className="flex items-center gap-2">
                    <span
                      className="w-6 border-t-2"
                      style={{ borderColor: chartTheme.series[0] }}
                    />
                    Occupation prévue
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className="w-6 border-t-2 border-dashed"
                      style={{ borderColor: chartTheme.axis.stroke }}
                    />
                    Capacité
                  </span>
                </div>
              </div>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartRows}
                  margin={{ top: 12, right: 12, bottom: 36, left: 0 }}
                >
                  <CartesianGrid {...chartTheme.grid} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value: string) =>
                      chartDateFormat.format(new Date(`${value}T00:00:00`))
                    }
                    stroke={chartTheme.axis.stroke}
                    tick={chartTheme.axis.tick}
                    tickLine={false}
                    axisLine={false}
                    padding={{ left: 28, right: 8 }}
                    interval={Math.max(0, Math.ceil(chartRows.length / 8) - 1)}
                    angle={-45}
                    textAnchor="end"
                    height={48}
                    tickMargin={8}
                  />
                  <YAxis
                    stroke={chartTheme.axis.stroke}
                    tick={chartTheme.axis.tick}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={58}
                    domain={[0, chartCapacityMax]}
                    tickFormatter={(value: number) =>
                      integerFormat.format(value)
                    }
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      const row = payload?.[0]?.payload
                      if (!active || !row) return null

                      const occupied = row.expectedOccupiedRooms
                      const capacity = row.capacity
                      const occupancyRate =
                        asPercentage(row.expectedOccupancyRate) ??
                        (occupied !== undefined &&
                        capacity !== undefined &&
                        capacity > 0
                          ? (occupied / capacity) * 100
                          : undefined)

                      return (
                        <div
                          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[var(--color-text)] shadow-[var(--shadow-card)]"
                          style={chartTheme.tooltip.contentStyle}
                        >
                          <p className="mb-2 font-semibold">
                            {formatDate(String(label))}
                          </p>
                          <p className="mb-1 text-sm">
                            Chambres occupées prévues :{' '}
                            {occupied === undefined
                              ? '—'
                              : numberFormat.format(occupied)}
                          </p>
                          <p className="mb-1 text-sm">
                            Capacité :{' '}
                            {capacity === undefined
                              ? '—'
                              : numberFormat.format(capacity)}
                          </p>
                          <p className="mb-0 text-sm">
                            Taux d’occupation :{' '}
                            {occupancyRate === undefined
                              ? '—'
                              : `${numberFormat.format(occupancyRate)} %`}
                          </p>
                          {row.risk && (
                            <Badge tone="danger">
                              Au-dessus du seuil
                            </Badge>
                          )}
                        </div>
                      )
                    }}
                  />
                  <Line
                    type="linear"
                    dataKey="expectedOccupiedRooms"
                    name="Occupation prévue"
                    stroke={chartTheme.series[0]}
                    strokeWidth={3}
                    activeDot={{ r: 6, fill: chartTheme.series[1] }}
                    dot={{ r: 3, fill: chartTheme.series[0] }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="capacity"
                    name="Capacité"
                    stroke={chartTheme.axis.stroke}
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                    connectNulls={false}
                  />
                  {chartRows
                    .filter(
                      (row) =>
                        row.risk && row.expectedOccupiedRooms !== undefined,
                    )
                    .map((row) => (
                      <ReferenceDot
                        key={row.date}
                        x={row.date}
                        y={row.expectedOccupiedRooms}
                        r={6}
                        fill="var(--color-danger)"
                        stroke="var(--color-surface)"
                        strokeWidth={2}
                      />
                    ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card as="section" className="min-w-0">
            <h2 className="mb-4 text-lg">Récapitulatif quotidien</h2>
            <DataTable
              columns={columns}
              data={rows}
              rowKey={(row, index) => row.date ?? index}
              pageSize={30}
              caption="Prévision quotidienne de l’occupation et jours à risque"
            />
          </Card>
        </>
      )}
    </main>
  )
}
