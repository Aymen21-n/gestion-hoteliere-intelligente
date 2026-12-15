import { useState, type FormEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  LabelList,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ApiRequestError } from '@/api'
import {
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  Slider,
  StatCard,
} from '@/components/ui'
import {
  type OverbookingRecommendation,
  useOverbookingRecommendation,
  useOverbookingSimulation,
} from '@/hooks/useOverbooking'
import { useRoomTypes } from '@/hooks/useRooms'

const numberFormat = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})
const integerFormat = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
})
const currencyFormat = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 2,
})

function getToday(): string {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return today.toISOString().slice(0, 10)
}

function asPercentage(value: number): number {
  return value >= 0 && value <= 1 ? value * 100 : value
}

function formatPercentage(value: number): string {
  return `${numberFormat.format(asPercentage(value))} %`
}

function formatError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 503) {
    return "Le service d'intelligence artificielle est indisponible pour le moment. Veuillez réessayer plus tard."
  }
  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

function Comparison({
  current,
  reference,
  formatter,
  differenceFormatter = formatter,
}: {
  current?: number
  reference?: number
  formatter: (value: number) => string
  differenceFormatter?: (value: number) => string
}) {
  if (current === undefined || reference === undefined) {
    return <span>Référence indisponible</span>
  }

  const difference = current - reference
  const sign = difference > 0 ? '+' : ''
  return (
    <span>
      Référence : {formatter(reference)} · Écart : {sign}
      {differenceFormatter(difference)}
    </span>
  )
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card as="section" className="min-w-0">
      <div className="mb-5">
        <h2 className="mb-1 text-lg">{title}</h2>
        <p className="mb-0 text-sm text-[var(--color-text-muted)]">
          {description}
        </p>
      </div>
      {children}
    </Card>
  )
}

export default function SimulationPage() {
  const [date, setDate] = useState(getToday)
  const [roomTypeId, setRoomTypeId] = useState('')
  const [riskThreshold, setRiskThreshold] = useState(0.1)
  const [relocationCost, setRelocationCost] = useState('')
  const [extraBookings, setExtraBookings] = useState('5')
  const [cancellationMultiplier, setCancellationMultiplier] = useState('1')
  const [roomsOutOfService, setRoomsOutOfService] = useState('')
  const [capacityOverride, setCapacityOverride] = useState('')
  const [capacityOverrideError, setCapacityOverrideError] = useState('')
  const [requestError, setRequestError] = useState<unknown>()
  const [results, setResults] = useState<{
    simulation: OverbookingRecommendation
    recommendation: OverbookingRecommendation
  }>()
  const prefersReducedMotion = useReducedMotion()
  const roomTypesQuery = useRoomTypes()
  const simulation = useOverbookingSimulation()
  const recommendation = useOverbookingRecommendation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const parsedCapacity =
      capacityOverride === '' ? undefined : Number(capacityOverride)
    if (
      parsedCapacity !== undefined &&
      (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0)
    ) {
      setCapacityOverrideError('La capacité forcée doit être un entier supérieur à 0.')
      return
    }

    setCapacityOverrideError('')
    const additionalBookings = Number(extraBookings)
    const maxExtraBookings = Math.max(20, additionalBookings)
    const sharedRequest = {
      date,
      ...(roomTypeId ? { roomTypeId: Number(roomTypeId) } : {}),
      riskThreshold,
      ...(relocationCost !== '' ? { relocationCost: Number(relocationCost) } : {}),
      maxExtraBookings,
      runs: 10000,
    }

    setRequestError(undefined)
    setResults(undefined)

    try {
      const [simulationResult, recommendationResult] = await Promise.all([
        simulation.mutateAsync({
          ...sharedRequest,
          extraBookings: additionalBookings,
          cancellationProbabilityMultiplier: Number(cancellationMultiplier),
          ...(roomsOutOfService !== ''
            ? { roomsOutOfService: Number(roomsOutOfService) }
            : {}),
          ...(parsedCapacity !== undefined
            ? { capacityOverride: parsedCapacity }
            : {}),
        }),
        recommendation.mutateAsync(sharedRequest),
      ])
      setResults({
        simulation: simulationResult,
        recommendation: recommendationResult,
      })
    } catch (error) {
      setRequestError(error)
    }
  }

  const isPending = simulation.isPending || recommendation.isPending
  const simulationResult = results?.simulation
  const baseRecommendation = results?.recommendation
  const scenarioPoint = simulationResult?.riskCurve?.find(
    (point) => point.extraBookings === Number(extraBookings),
  )
  const riskCurve = (simulationResult?.riskCurve ?? [])
    .filter(
      (point): point is typeof point & { extraBookings: number; refusalRisk: number } =>
        point.extraBookings !== undefined && point.refusalRisk !== undefined,
    )
    .map((point) => ({
      extraBookings: point.extraBookings,
      refusalRisk: asPercentage(point.refusalRisk),
    }))
    .sort((a, b) => a.extraBookings - b.extraBookings)
  const attendanceData =
    simulationResult?.expectedShowUps === undefined ||
    simulationResult.capacity === undefined
      ? []
      : [
          {
            label: 'Présents attendus',
            value: simulationResult.expectedShowUps,
            displayValue: numberFormat.format(simulationResult.expectedShowUps),
          },
          {
            label: 'Capacité',
            value: simulationResult.capacity,
            displayValue: integerFormat.format(simulationResult.capacity),
          },
        ]
  const attendanceMax =
    attendanceData.length > 0
      ? Math.ceil(
          Math.max(...attendanceData.map((entry) => entry.value)) + 2,
        )
      : 1
  const expectedShowUpsExceedCapacity =
    simulationResult?.expectedShowUps !== undefined &&
    simulationResult.capacity !== undefined &&
    simulationResult.expectedShowUps > simulationResult.capacity
  const simulatedRisk = scenarioPoint?.refusalRisk
  const simulatedGain = scenarioPoint?.expectedGain
  const baselineRisk = baseRecommendation?.refusalRiskAtRecommendation
  const baselineGain = baseRecommendation?.expectedGain

  return (
    <main className="space-y-6">
      <PageHeader
        eyebrow="Pilotage des risques"
        title="Simulation de surréservation"
        description="Évaluez l’effet de scénarios de réservation et de capacité sur le risque de refus."
      />

      <Card as="section" className="space-y-5">
        <h2 className="text-xl">Paramètres « et si »</h2>
        <form
          className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:grid-cols-3"
          onSubmit={handleSubmit}
          noValidate
        >
          <Input
            type="date"
            name="simulation-date"
            label="Date d’arrivée"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />

          <Select
            name="simulation-room-type"
            label="Type de chambre"
            value={roomTypeId}
            onChange={(event) => setRoomTypeId(event.target.value)}
            disabled={roomTypesQuery.isLoading}
          >
            <option value="">Tous les types de chambre</option>
            {(roomTypesQuery.data ?? []).map((roomType) =>
              roomType.id === undefined ? null : (
                <option key={roomType.id} value={roomType.id}>
                  {roomType.name} ({roomType.code})
                </option>
              ),
            )}
          </Select>

          <Input
            type="number"
            name="simulation-relocation-cost"
            label="Coût de relogement (€)"
            hint="Laissez vide pour utiliser le réglage de l’hôtel."
            min="0"
            step="0.01"
            value={relocationCost}
            onChange={(event) => setRelocationCost(event.target.value)}
          />

          <Input
            type="number"
            name="simulation-extra-bookings"
            label="Réservations en plus"
            min="0"
            step="1"
            value={extraBookings}
            onChange={(event) => setExtraBookings(event.target.value)}
            required
          />

          <Input
            type="number"
            name="simulation-cancellation-multiplier"
            label="Multiplicateur d’annulation"
            min="0"
            step="0.1"
            value={cancellationMultiplier}
            onChange={(event) => setCancellationMultiplier(event.target.value)}
            required
          />

          <Input
            type="number"
            name="simulation-rooms-out-of-service"
            label="Chambres hors service"
            min="0"
            step="1"
            value={roomsOutOfService}
            onChange={(event) => setRoomsOutOfService(event.target.value)}
          />

          <Input
            type="number"
            name="simulation-capacity-override"
            label="Capacité forcée"
            min="1"
            step="1"
            value={capacityOverride}
            placeholder="Capacité réelle de l'hôtel"
            onChange={(event) => {
              const value = event.target.value
              setCapacityOverride(value)
              if (
                value === '' ||
                (Number.isInteger(Number(value)) && Number(value) > 0)
              ) {
                setCapacityOverrideError('')
              }
            }}
            error={capacityOverrideError || undefined}
          />

          <Slider
            name="simulation-risk-threshold"
            label={`Seuil de risque : ${numberFormat.format(riskThreshold * 100)} %`}
            min="0.01"
            max="1"
            step="0.01"
            value={riskThreshold}
            onChange={(event) => setRiskThreshold(Number(event.target.value))}
            hint="Seuil maximal de risque de refus accepté."
          />

          <Button type="submit" size="lg" disabled={isPending || !date}>
            {isPending ? 'Simulation en cours…' : 'Lancer la simulation'}
          </Button>
        </form>

        {roomTypesQuery.isLoading && (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            Chargement des types de chambre…
          </p>
        )}
        {roomTypesQuery.isError && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            Impossible de charger les types de chambre. La simulation reste
            disponible pour l’ensemble de l’hôtel.
          </p>
        )}
        {isPending && (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            Calcul de la simulation et de la recommandation de référence…
          </p>
        )}
        {requestError && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] bg-[var(--color-danger-soft)] p-3 text-[var(--color-danger)]"
          >
            {formatError(requestError)}
          </p>
        )}
      </Card>

      {simulationResult && baseRecommendation && (
        <motion.section
          aria-label="Résultats de la simulation"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard
              label="Risque de refus simulé"
              value={simulatedRisk === undefined ? '—' : formatPercentage(simulatedRisk)}
              detail={
                <Comparison
                  current={simulatedRisk === undefined ? undefined : asPercentage(simulatedRisk)}
                  reference={baselineRisk === undefined ? undefined : asPercentage(baselineRisk)}
                  formatter={(value) => `${numberFormat.format(value)} %`}
                  differenceFormatter={(value) => `${numberFormat.format(value)} pt`}
                />
              }
            />
            <StatCard
              label="Gain attendu"
              value={simulatedGain === undefined ? '—' : currencyFormat.format(simulatedGain)}
              detail={
                <Comparison
                  current={simulatedGain}
                  reference={baselineGain}
                  formatter={currencyFormat.format}
                />
              }
            />
            <StatCard
              label="Présents attendus"
              value={
                simulationResult.expectedShowUps === undefined
                  ? '—'
                  : numberFormat.format(simulationResult.expectedShowUps)
              }
              detail={
                <Comparison
                  current={simulationResult.expectedShowUps}
                  reference={baseRecommendation.expectedShowUps}
                  formatter={numberFormat.format}
                />
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ChartCard
              title="Risque de refus selon les réservations en plus"
              description="Les repères indiquent le scénario simulé et le seuil maximal de risque."
            >
              {riskCurve.length > 0 ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={riskCurve} margin={{ top: 36, right: 88, bottom: 42, left: 0 }}>
                      <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="extraBookings"
                        stroke="var(--color-text-muted)"
                        tickLine={false}
                        label={{ value: 'Réservations en plus', position: 'insideBottom', offset: -22, fill: 'var(--color-text-muted)' }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(value: number) => `${numberFormat.format(value)} %`}
                        stroke="var(--color-text-muted)"
                        tickLine={false}
                        width={58}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          const point = payload?.[0]?.payload
                          if (!active || !point) return null

                          return (
                            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-text)] shadow-[var(--shadow-soft)]">
                              {integerFormat.format(point.extraBookings)}{' '}
                              réservations en plus :{' '}
                              {numberFormat.format(point.refusalRisk)} % de
                              risque de refus
                            </div>
                          )
                        }}
                      />
                      <ReferenceLine
                        x={Number(extraBookings)}
                        stroke="var(--color-accent)"
                        strokeDasharray="5 5"
                        label={{ value: 'Scénario', fill: 'var(--color-accent)', position: 'top' }}
                      />
                      {simulationResult.riskThreshold !== undefined && (
                        <ReferenceLine
                          y={asPercentage(simulationResult.riskThreshold)}
                          stroke="var(--color-danger)"
                          strokeDasharray="5 5"
                          label={{
                            value: 'Seuil de risque',
                            fill: 'var(--color-danger)',
                            position: 'right',
                            offset: 8,
                          }}
                        />
                      )}
                      {simulatedRisk !== undefined && (
                        <ReferenceDot
                          x={Number(extraBookings)}
                          y={asPercentage(simulatedRisk)}
                          r={6}
                          fill="var(--color-accent)"
                          stroke="var(--color-surface)"
                          strokeWidth={2}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="refusalRisk"
                        name="Risque de refus"
                        stroke="var(--color-primary)"
                        strokeWidth={3}
                        activeDot={{ r: 6, fill: 'var(--color-accent)' }}
                        dot={{ r: 3, fill: 'var(--color-primary)' }}
                        isAnimationActive={!prefersReducedMotion}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-[var(--color-text-muted)]">
                  La courbe de risque n’est pas disponible pour ce résultat.
                </p>
              )}
            </ChartCard>

            <ChartCard
              title="Présence attendue et capacité"
              description="Comparaison du nombre de présents estimés à la capacité simulée."
            >
              {attendanceData.length > 0 ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendanceData} margin={{ top: 28, right: 12, bottom: 4, left: 0 }}>
                      <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                      <XAxis dataKey="label" stroke="var(--color-text-muted)" tickLine={false} />
                      <YAxis
                        stroke="var(--color-text-muted)"
                        tickLine={false}
                        allowDecimals={false}
                        domain={[0, attendanceMax]}
                        tickCount={5}
                        tickFormatter={(value: number) => integerFormat.format(value)}
                      />
                      <Tooltip
                        contentStyle={{
                          borderColor: 'var(--color-border)',
                          borderRadius: 'var(--radius-md)',
                          backgroundColor: 'var(--color-surface)',
                          color: 'var(--color-text)',
                          boxShadow: 'var(--shadow-soft)',
                        }}
                        formatter={(value) => [numberFormat.format(Number(value)), 'Chambres']}
                      />
                      <Bar
                        dataKey="value"
                        name="Chambres"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={!prefersReducedMotion}
                      >
                        {attendanceData.map((entry) => (
                          <Cell
                            key={entry.label}
                            fill={
                              entry.label === 'Présents attendus' &&
                              expectedShowUpsExceedCapacity
                                ? 'var(--color-danger)'
                                : entry.label === 'Présents attendus'
                                  ? 'var(--color-primary)'
                                  : 'var(--color-accent)'
                            }
                          />
                        ))}
                        <LabelList
                          dataKey="displayValue"
                          position="top"
                          fill="var(--color-text)"
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-[var(--color-text-muted)]">
                  Les présents attendus ou la capacité ne sont pas disponibles.
                </p>
              )}
            </ChartCard>
          </div>
        </motion.section>
      )}
    </main>
  )
}
