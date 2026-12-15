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
  Input,
  PageHeader,
  Slider,
  type DataTableColumn,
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
      />

      <Card
        as="section"
        className="grid grid-cols-1 items-end gap-5 md:grid-cols-2"
      >
        <Input
          type="date"
          name="forecast-from"
          label="Date de départ"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          required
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
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des prévisions d’occupation…
        </p>
      )}

      {forecast.isError && (
        <p
          role="alert"
          className="rounded-[var(--radius-sm)] bg-[var(--color-danger-soft)] p-3 text-[var(--color-danger)]"
        >
          {formatError(forecast.error)}
        </p>
      )}

      {forecast.data && forecast.data.length === 0 && (
        <Card as="section">
          <p className="m-0 text-sm text-[var(--color-text-muted)]">
            Aucune prévision d’occupation n’est disponible pour cette période.
          </p>
        </Card>
      )}

      {rows.length > 0 && (
        <>
          <Card as="section" className="min-w-0">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="mb-1 text-lg">Occupation prévue sur 30 jours</h2>
                <p className="mb-0 text-sm text-[var(--color-text-muted)]">
                  Comparaison des chambres occupées prévues à la capacité de
                  l’hôtel.
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="w-6 border-t-2 border-[var(--color-primary)]" />
                    Occupation prévue
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-6 border-t-2 border-dashed border-[var(--color-text-muted)]" />
                    Capacité
                  </span>
                </div>
              </div>
              <Badge tone={riskDaysCount > 0 ? 'danger' : 'success'}>
                {riskDaysCount > 0
                  ? `${riskDaysCount} jours à risque (> ${riskThreshold} %)`
                  : `Aucun jour à risque (> ${riskThreshold} %)`}
              </Badge>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartRows}
                  margin={{ top: 12, right: 12, bottom: 36, left: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--color-border)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value: string) =>
                      chartDateFormat.format(new Date(`${value}T00:00:00`))
                    }
                    stroke="var(--color-text-muted)"
                    tickLine={false}
                    padding={{ left: 28, right: 8 }}
                    interval={Math.max(0, Math.ceil(chartRows.length / 8) - 1)}
                    angle={-45}
                    textAnchor="end"
                    height={48}
                    tickMargin={8}
                  />
                  <YAxis
                    stroke="var(--color-text-muted)"
                    tickLine={false}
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
                          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[var(--color-text)] shadow-[var(--shadow-soft)]"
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
                    stroke="var(--color-primary)"
                    strokeWidth={3}
                    activeDot={{ r: 6, fill: 'var(--color-accent)' }}
                    dot={{ r: 3, fill: 'var(--color-primary)' }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="capacity"
                    name="Capacité"
                    stroke="var(--color-text-muted)"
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
