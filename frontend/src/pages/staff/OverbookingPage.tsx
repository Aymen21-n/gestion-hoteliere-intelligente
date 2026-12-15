import { useEffect, useState, type FormEvent } from 'react'
import { ApiRequestError } from '@/api'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Slider,
  Skeleton,
  StatCard,
} from '@/components/ui'
import { useOverbookingRecommendation } from '@/hooks/useOverbooking'
import { useRoomTypes } from '@/hooks/useRooms'

const numberFormat = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})
const currencyFormat = (value: number) => formatCurrency(value)

function getToday(): string {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return today.toISOString().slice(0, 10)
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 503) {
    return "Le service d'intelligence artificielle est indisponible pour le moment. Veuillez réessayer plus tard."
  }
  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

function RiskGauge({
  risk,
  threshold,
}: {
  risk: number
  threshold: number
}) {
  const riskPercent = Math.min(1, Math.max(0, risk)) * 100
  const [animatedRisk, setAnimatedRisk] = useState(0)

  useEffect(() => {
    setAnimatedRisk(riskPercent)
  }, [riskPercent])

  const riskColor =
    risk > threshold ? 'var(--color-danger)' : 'var(--color-success)'
  const riskAngle = Math.PI * (1 - animatedRisk / 100)
  const indicatorX = 100 + 80 * Math.cos(riskAngle)
  const indicatorY = 100 - 80 * Math.sin(riskAngle)

  return (
    <figure className="m-0 flex flex-col items-center">
      <svg
        className="w-full max-w-64 overflow-visible"
        viewBox="0 0 200 118"
        role="img"
        aria-label={`Risque de refus : ${numberFormat.format(riskPercent)} %`}
      >
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          pathLength="100"
          stroke="var(--color-border)"
          strokeLinecap="round"
          strokeWidth="14"
        />
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          pathLength="100"
          stroke={riskColor}
          strokeDasharray="100"
          strokeDashoffset={100 - animatedRisk}
          strokeLinecap="round"
          strokeWidth="14"
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700 motion-safe:ease-out"
        />
        <circle
          cx={indicatorX}
          cy={indicatorY}
          r="5"
          fill="var(--color-surface)"
          stroke={riskColor}
          strokeWidth="3"
          className="motion-safe:transition-[cx,cy] motion-safe:duration-700 motion-safe:ease-out"
          aria-hidden="true"
        />
        <text
          x="100"
          y="82"
          textAnchor="middle"
          fill="var(--color-text)"
          className="font-sans text-2xl font-semibold"
        >
          {numberFormat.format(riskPercent)} %
        </text>
      </svg>
      <figcaption className="-mt-2 text-sm text-[var(--color-text-muted)]">
        Risque de refus à la recommandation
      </figcaption>
    </figure>
  )
}

export default function OverbookingPage() {
  const [date, setDate] = useState(getToday)
  const [roomTypeId, setRoomTypeId] = useState('')
  const [riskThreshold, setRiskThreshold] = useState(0.1)
  const [relocationCost, setRelocationCost] = useState('')
  const [maxExtraBookings, setMaxExtraBookings] = useState('20')
  const roomTypesQuery = useRoomTypes()
  const recommendation = useOverbookingRecommendation()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const request = {
      date,
      ...(roomTypeId ? { roomTypeId: Number(roomTypeId) } : {}),
      riskThreshold,
      relocationCost: Number(relocationCost),
      maxExtraBookings: Number(maxExtraBookings),
      runs: 10000,
    }

    recommendation.mutate(request)
  }

  const result = recommendation.data
  const expectedShowUps = result?.expectedShowUps
  const capacity = result?.capacity
  const resultThreshold = result?.riskThreshold ?? riskThreshold

  return (
    <main className="space-y-6">
      <PageHeader
        eyebrow="Pilotage des risques"
        title="Recommandation de surréservation"
        description="Estimez le nombre de réservations supplémentaires en fonction du risque accepté."
      />

      <Card as="section" className="space-y-5">
        <h2 className="text-xl">Paramètres de simulation</h2>
        <form
          className="grid grid-cols-1 items-end gap-5 md:grid-cols-2 xl:grid-cols-3"
          onSubmit={handleSubmit}
        >
          <Input
            type="date"
            name="date"
            label="Date d’arrivée"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
            hint="Choisissez la date d’arrivée à analyser."
          />

          <Select
            name="roomTypeId"
            label="Type de chambre"
            value={roomTypeId}
            onChange={(event) => setRoomTypeId(event.target.value)}
            disabled={roomTypesQuery.isLoading || roomTypesQuery.isError}
            hint="Laissez tous les types pour analyser l’ensemble de l’hôtel."
          >
            <option value="">Tous les types de chambre</option>
            {roomTypesQuery.data?.map((roomType) =>
              roomType.id === undefined ? null : (
                <option key={roomType.id} value={roomType.id}>
                  {roomType.name} ({roomType.code})
                </option>
              ),
            )}
          </Select>

          <Input
            type="number"
            name="relocationCost"
            label="Coût de relogement (€)"
            min="0"
            step="0.01"
            value={relocationCost}
            onChange={(event) => setRelocationCost(event.target.value)}
            required
            hint="Coût estimé du relogement d’un client refusé."
          />

          <Slider
            name="riskThreshold"
            label={`Seuil de risque accepté : ${numberFormat.format(riskThreshold * 100)} %`}
            min="0.01"
            max="1"
            step="0.01"
            value={riskThreshold}
            onChange={(event) => setRiskThreshold(Number(event.target.value))}
            hint="Risque maximal de refus pour les clients."
          />

          <Input
            type="number"
            name="maxExtraBookings"
            label="Maximum de réservations en plus"
            min="0"
            step="1"
            value={maxExtraBookings}
            onChange={(event) => setMaxExtraBookings(event.target.value)}
            required
            hint="Limite supérieure des réservations supplémentaires à tester."
          />

          <div className="flex justify-end md:col-span-2 xl:col-span-3">
            <Button
              type="submit"
              size="lg"
              disabled={recommendation.isPending || !date}
            >
              {recommendation.isPending
                ? 'Calcul en cours…'
                : 'Calculer la recommandation'}
            </Button>
          </div>
        </form>

        {roomTypesQuery.isLoading && (
          <div role="status" aria-label="Chargement des types de chambre">
            <Skeleton className="w-48" />
          </div>
        )}
        {roomTypesQuery.isError && (
          <div role="alert">
            <EmptyState
              title="Types de chambre indisponibles"
              description="Impossible de charger les types de chambre. La recommandation reste disponible pour l’ensemble de l’hôtel."
            />
          </div>
        )}
        {recommendation.isPending && (
          <div
            role="status"
            aria-label="Analyse des réservations et calcul du risque"
            aria-busy="true"
            className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3"
          >
            {[1, 2, 3].map((item) => (
              <Card key={item} className="min-h-36">
                <Skeleton className="mb-5 w-2/3" />
                <Skeleton variant="rect" className="h-12 w-3/4" />
              </Card>
            ))}
          </div>
        )}
        {recommendation.isError && (
          <div role="alert">
            <EmptyState
              title="Recommandation indisponible"
              description={getErrorMessage(recommendation.error)}
            />
          </div>
        )}
      </Card>

      {result && (
        <section aria-label="Résultat de la recommandation">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 text-2xl">Résultat de l’analyse</h2>
            {result.modelVersion && (
              <Badge tone="info">Modèle {result.modelVersion}</Badge>
            )}
          </div>
          <div className="mb-4 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
            <StatCard
              label="Réservations supplémentaires recommandées"
              value={result.recommendedExtraBookings ?? '—'}
              detail="Pour le seuil de risque choisi"
            />
            <StatCard
              label="Gain attendu de référence"
              value={
                result.expectedGain === undefined
                  ? '—'
                  : currencyFormat(result.expectedGain)
              }
              detail={
                result.expectedCancellations === undefined
                  ? 'Estimation financière'
                  : `Annulations attendues : ${numberFormat.format(result.expectedCancellations)}`
              }
            />
          </div>

          <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
            <Card as="section" className="flex h-full min-h-64 items-center justify-center">
              {result.refusalRiskAtRecommendation !== undefined ? (
                <RiskGauge
                  risk={result.refusalRiskAtRecommendation}
                  threshold={resultThreshold}
                />
              ) : (
                <EmptyState
                  title="Risque indisponible"
                  description="Le risque de refus n’est pas disponible pour cette recommandation."
                />
              )}
            </Card>

            <Card as="section" className="flex h-full min-h-64 flex-col justify-center">
              <h3 className="mb-3 text-lg">
                Présence attendue sans réservation en plus
              </h3>
              <p className="mb-3 text-3xl font-semibold">
                {expectedShowUps === undefined
                  ? '—'
                  : numberFormat.format(expectedShowUps)}
                <span className="text-lg font-normal text-[var(--color-text-muted)]">
                  {' '}
                  / {capacity === undefined ? '—' : numberFormat.format(capacity)}
                </span>
              </p>
              <ProgressBar
                label="Présence attendue par rapport à la capacité"
                max={capacity && capacity > 0 ? capacity : 1}
                value={expectedShowUps ?? 0}
                tone={
                  expectedShowUps !== undefined &&
                  capacity !== undefined &&
                  expectedShowUps > capacity
                    ? 'danger'
                    : 'neutral'
                }
              />
            </Card>
          </div>
        </section>
      )}

      {!result && !recommendation.isPending && !recommendation.isError && (
        <Card as="section">
          <EmptyState
            title="Aucune recommandation à afficher"
            description="Renseignez les paramètres puis lancez le calcul pour obtenir une recommandation."
          />
        </Card>
      )}
    </main>
  )
}
