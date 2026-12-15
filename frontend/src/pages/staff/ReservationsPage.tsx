import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/useAuth'
import { ApiRequestError } from '@/api'
import type { components } from '@/api/schema'
import { getCountryName } from '@/constants/countries'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Skeleton,
  Toast,
  type DataTableColumn,
} from '@/components/ui'
import {
  RESERVATIONS_PAGE_SIZE,
  useAvailableReservationRooms,
  useCancelReservation,
  useCreateReservation,
  useRecomputeReservationPrediction,
  useReservation,
  useReservationClients,
  useReservationRoomTypes,
  useReservations,
  type Reservation,
  type ReservationFilters,
  type ReservationRequest,
  type ReservationStatus,
  type RiskLevel,
} from '@/hooks/useReservations'
import {
  useCreateReservationInvoice,
  useInvoicePdf,
  usePaymentRefunds,
  useRefundPayment,
  useReservationInvoices,
  useReservationPayments,
} from '@/hooks/useReservationPayments'

type Client = components['schemas']['Client']
type Prediction = components['schemas']['Prediction']
type PredictionFactor = NonNullable<Prediction['topFactors']>[number]
type MealPlan = components['schemas']['MealPlan']
type DepositType = components['schemas']['DepositType']
type MarketSegment = components['schemas']['MarketSegment']
type DistributionChannel = components['schemas']['DistributionChannel']
type CustomerType = components['schemas']['CustomerType']
type Payment = components['schemas']['Payment']
type Refund = components['schemas']['Refund']
type Invoice = components['schemas']['Invoice']

const statuses: ReservationStatus[] = [
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELED',
  'NO_SHOW',
]
const riskLevels: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH']

const statusLabels: Record<ReservationStatus, string> = {
  CONFIRMED: 'Confirmée',
  CHECKED_IN: 'Arrivée effectuée',
  CHECKED_OUT: 'Terminée',
  CANCELED: 'Annulée',
  NO_SHOW: 'Non-présentation',
}
const riskLabels: Record<RiskLevel, string> = {
  LOW: 'Faible',
  MEDIUM: 'Moyen',
  HIGH: 'Élevé',
}
const predictionFactorLabels: Record<string, string> = {
  lead_time: 'Délai de réservation',
  arrival_date_month: 'Mois d’arrivée',
  stays_in_weekend_nights: 'Nuits de week-end',
  stays_in_week_nights: 'Nuits en semaine',
  adults: 'Nombre d’adultes',
  children: 'Nombre d’enfants',
  babies: 'Nombre de bébés',
  meal: 'Formule de repas',
  country: 'Pays de résidence',
  market_segment: 'Origine de la réservation',
  distribution_channel: 'Canal de réservation',
  is_repeated_guest: 'Client déjà venu',
  previous_cancellations: 'Annulations précédentes',
  previous_bookings_not_canceled: 'Séjours précédents effectués',
  reserved_room_type: 'Type de chambre réservé',
  booking_changes: 'Modifications de la réservation',
  deposit_type: 'Conditions de paiement',
  has_company: 'Réservation liée à une entreprise',
  customer_type: 'Type de clientèle',
  adr: 'Tarif par nuit',
  total_of_special_requests: 'Demandes particulières',
}

function isEstablishmentFactor(factor: PredictionFactor): boolean {
  return factor.feature?.trim().toLowerCase() === 'hotel'
    || factor.label?.trim().toLocaleLowerCase('fr-FR').startsWith('établissement') === true
}

function getPredictionFactorLabel(factor: PredictionFactor): string {
  const feature = factor.feature?.trim().toLowerCase()
  return feature ? predictionFactorLabels[feature] ?? 'Autre facteur' : 'Autre facteur'
}

function getFactorImpactMagnitude(factor: PredictionFactor): number | undefined {
  return typeof factor.impact === 'number' && Number.isFinite(factor.impact)
    ? Math.abs(factor.impact)
    : undefined
}

const mealPlans: { value: MealPlan; label: string }[] = [
  { value: 'NO_MEAL', label: 'Sans repas' },
  { value: 'BB', label: 'Petit-déjeuner' },
  { value: 'HB', label: 'Demi-pension' },
  { value: 'FB', label: 'Pension complète' },
]
const depositTypes: { value: DepositType; label: string }[] = [
  { value: 'NO_DEPOSIT', label: 'Aucun acompte' },
  { value: 'NON_REFUND', label: 'Non remboursable' },
  { value: 'REFUNDABLE', label: 'Remboursable' },
]
const marketSegments: { value: MarketSegment; label: string }[] = [
  { value: 'ONLINE_TA', label: 'Agence en ligne' },
  { value: 'OFFLINE_TA_TO', label: 'Agence / tour-opérateur' },
  { value: 'DIRECT', label: 'Direct' },
  { value: 'GROUPS', label: 'Groupes' },
  { value: 'CORPORATE', label: 'Entreprise' },
  { value: 'COMPLEMENTARY', label: 'Complémentaire' },
  { value: 'AVIATION', label: 'Aérien' },
]
const distributionChannels: { value: DistributionChannel; label: string }[] = [
  { value: 'TA_TO', label: 'Agence / tour-opérateur' },
  { value: 'DIRECT', label: 'Direct' },
  { value: 'CORPORATE', label: 'Entreprise' },
  { value: 'GDS', label: 'GDS' },
]
const customerTypes: { value: CustomerType; label: string }[] = [
  { value: 'TRANSIENT', label: 'Individuel' },
  { value: 'TRANSIENT_PARTY', label: 'Groupe individuel' },
  { value: 'CONTRACT', label: 'Contrat' },
  { value: 'GROUP', label: 'Groupe' },
]

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    const fieldMessages = error.fieldErrors
      ?.map((fieldError) =>
        fieldError.field && fieldError.message
          ? `${fieldError.field} : ${fieldError.message}`
          : fieldError.message,
      )
      .filter((message): message is string => Boolean(message))

    return fieldMessages?.length
      ? `${error.message} ${fieldMessages.join(' ')}`
      : error.message
  }

  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

function getClientName(client?: Client): string {
  return [client?.firstName, client?.lastName].filter(Boolean).join(' ') || '—'
}

function getStatusLabel(status?: ReservationStatus): string {
  return status ? statusLabels[status] : '—'
}

function formatDate(value?: string): string {
  if (!value) return '—'

  return new Intl.DateTimeFormat('fr-FR').format(
    new Date(`${value.slice(0, 10)}T00:00:00`),
  )
}

function formatPrice(value?: number | null): string {
  if (value === undefined || value === null) return '—'
  return formatCurrency(value)
}

function formatPaymentAmount(value?: number | null, currency?: string | null): string {
  if (value === undefined || value === null) return '—'
  return formatCurrency(value, currency)
}

function formatDateTime(value?: string): string {
  if (!value) return '—'

  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function getPaymentStatus(status?: Payment['status']): {
  label: string
  tone: 'neutral' | 'success' | 'warning' | 'danger'
} {
  switch (status) {
    case 'SUCCEEDED':
      return { label: 'Réussi', tone: 'success' }
    case 'PENDING':
      return { label: 'En attente', tone: 'warning' }
    case 'FAILED':
      return { label: 'Échoué', tone: 'danger' }
    case 'REFUNDED':
      return { label: 'Remboursé', tone: 'neutral' }
    case 'PARTIALLY_REFUNDED':
      return { label: 'Partiellement remboursé', tone: 'warning' }
    default:
      return { label: 'Inconnu', tone: 'neutral' }
  }
}

function getRefundStatus(status?: Refund['status']): {
  label: string
  tone: 'neutral' | 'success' | 'warning' | 'danger'
} {
  switch (status) {
    case 'SUCCEEDED':
      return { label: 'Réussi', tone: 'success' }
    case 'PENDING':
      return { label: 'En attente', tone: 'warning' }
    case 'FAILED':
      return { label: 'Échoué', tone: 'danger' }
    default:
      return { label: 'Inconnu', tone: 'neutral' }
  }
}

function getInvoiceStatus(status?: Invoice['status']): {
  label: string
  tone: 'neutral' | 'success' | 'warning' | 'info'
} {
  switch (status) {
    case 'ISSUED':
      return { label: 'Émise', tone: 'info' }
    case 'PAID':
      return { label: 'Payée', tone: 'success' }
    case 'CREDITED':
      return { label: 'Créditée', tone: 'warning' }
    default:
      return { label: 'Inconnue', tone: 'neutral' }
  }
}

function PaymentItem({
  payment,
  reservationId,
  canManagePayments,
}: {
  payment: Payment
  reservationId: number
  canManagePayments: boolean
}) {
  const paymentId = payment.id
  const refundsQuery = usePaymentRefunds(paymentId)
  const refundPayment = useRefundPayment()
  const [isRefundOpen, setIsRefundOpen] = useState(false)

  function handleRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (paymentId === undefined) return

    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
    if (!reason) return

    refundPayment.mutate(
      { paymentId, reservationId, reason },
      { onSuccess: () => setIsRefundOpen(false) },
    )
  }

  const status = getPaymentStatus(payment.status)

  return (
    <Card as="section">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="mb-1">Paiement #{payment.id ?? '—'}</h4>
          <p className="mb-0 text-sm text-[var(--color-text-muted)]">{formatDateTime(payment.createdAt)}</p>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-[var(--color-text-muted)]">Montant</dt><dd className="m-0 font-medium">{formatPaymentAmount(payment.amount, payment.currency)}</dd></div>
        <div><dt className="text-[var(--color-text-muted)]">Moyen</dt><dd className="m-0 font-medium">{payment.method ?? '—'}</dd></div>
        <div><dt className="text-[var(--color-text-muted)]">Option</dt><dd className="m-0 font-medium">{payment.paymentOption === 'DEPOSIT' ? 'Acompte' : payment.paymentOption === 'FULL' ? 'Totalité' : '—'}</dd></div>
      </dl>

      <div className="mt-5 border-t border-[var(--color-border)] pt-4">
      <h5>Remboursements</h5>
      {refundsQuery.isPending ? (
        <div className="space-y-2" role="status" aria-label="Chargement des remboursements" aria-busy="true">
          <Skeleton className="w-full" />
          <Skeleton className="w-3/4" />
        </div>
      ) : refundsQuery.isError ? (
        <div role="alert">
          <EmptyState
            title="Remboursements indisponibles"
            description={getErrorMessage(refundsQuery.error)}
            action={
              <Button variant="secondary" onClick={() => void refundsQuery.refetch()}>
                Réessayer
              </Button>
            }
          />
        </div>
      ) : refundsQuery.data.length === 0 ? (
        <EmptyState
          title="Aucun remboursement"
          description="Aucun remboursement n’a encore été enregistré pour ce paiement."
          className="!p-4"
        />
      ) : (
        <ul>
          {refundsQuery.data.map((refund) => {
            const refundStatus = getRefundStatus(refund.status)
            return (
              <li key={refund.id ?? `${refund.createdAt}-${refund.amount}`}>
                {formatPaymentAmount(refund.amount, payment.currency)} — {refund.reason ?? 'Motif non renseigné'} —{' '}
                <Badge tone={refundStatus.tone}>{refundStatus.label}</Badge>
                {' — '}{formatDateTime(refund.createdAt)}
              </li>
            )
          })}
        </ul>
      )}

      {canManagePayments &&
        paymentId !== undefined &&
        (payment.status === 'SUCCEEDED' || payment.status === 'PARTIALLY_REFUNDED') && (
          <div className="mt-4 flex justify-end">
          <Button
            variant="danger"
            onClick={() => setIsRefundOpen(true)}
            disabled={refundPayment.isPending}
          >
            Rembourser
          </Button>
          </div>
        )}
      </div>

      {isRefundOpen && canManagePayments && (
        <Dialog
          open={isRefundOpen}
          onClose={() => {
            if (!refundPayment.isPending) setIsRefundOpen(false)
          }}
          title="Confirmer le remboursement"
          description={`Montant du paiement concerné : ${formatPaymentAmount(payment.amount, payment.currency)}. Le montant remboursable est calculé par l’API.`}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setIsRefundOpen(false)}
                disabled={refundPayment.isPending}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                form={`refund-form-${paymentId}`}
                variant="danger"
                disabled={refundPayment.isPending}
              >
                {refundPayment.isPending ? 'Remboursement…' : 'Confirmer'}
              </Button>
            </>
          }
        >
          <form id={`refund-form-${paymentId}`} onSubmit={handleRefund}>
            <Field label="Motif du remboursement" id={`refundReason-${paymentId}`}>
              <input id={`refundReason-${paymentId}`} className="ui-input h-10" name="reason" required autoFocus />
            </Field>
            {refundPayment.error && (
              <p role="alert">{getErrorMessage(refundPayment.error)}</p>
            )}
          </form>
        </Dialog>
      )}
    </Card>
  )
}

function ReservationPayments({
  reservationId,
  canManagePayments,
}: {
  reservationId: number
  canManagePayments: boolean
}) {
  const paymentsQuery = useReservationPayments(reservationId)
  const invoicesQuery = useReservationInvoices(reservationId)
  const createInvoice = useCreateReservationInvoice()
  const downloadInvoice = useInvoicePdf()
  const payments = paymentsQuery.data ?? []
  const invoices = invoicesQuery.data ?? []
  const summary = payments[0]

  function downloadPdf(invoice: Invoice) {
    if (invoice.id === undefined) return

    downloadInvoice.mutate(invoice.id, {
      onSuccess: (pdf) => {
        const url = URL.createObjectURL(pdf)
        const link = document.createElement('a')
        link.href = url
        link.download = `${invoice.number ?? `facture-${invoice.id}`}.pdf`
        document.body.append(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      },
    })
  }

  return (
    <>
      <Card as="section">
        <h3>Paiements</h3>
        {paymentsQuery.isPending ? (
          <div className="space-y-3" role="status" aria-label="Chargement des paiements" aria-busy="true">
            <Skeleton className="w-1/2" />
            <Skeleton className="w-3/4" />
            <Skeleton className="w-full" />
          </div>
        ) : paymentsQuery.isError ? (
          <div role="alert">
            <EmptyState
              title="Paiements indisponibles"
              description={getErrorMessage(paymentsQuery.error)}
              action={
                <Button variant="secondary" onClick={() => void paymentsQuery.refetch()}>
                  Réessayer
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <p><strong>Total TTC :</strong> {formatPaymentAmount(summary?.totalTtc, payments[0]?.currency)}</p>
            <p><strong>Déjà payé :</strong> {formatPaymentAmount(summary?.alreadyPaid, payments[0]?.currency)}</p>
            <p><strong>Solde restant :</strong> {formatPaymentAmount(summary?.remaining, payments[0]?.currency)}</p>
            {payments.length === 0 ? (
              <EmptyState title="Aucun paiement" description="Aucun paiement n’est enregistré pour cette réservation." />
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4">
                {payments.map((payment, index) => (
                  <PaymentItem
                    key={payment.id ?? `payment-${index}`}
                    payment={payment}
                    reservationId={reservationId}
                    canManagePayments={canManagePayments}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </Card>

      <Card as="section">
        <h3>Factures</h3>
        {invoicesQuery.isPending ? (
          <div className="space-y-3" role="status" aria-label="Chargement des factures" aria-busy="true">
            <Skeleton className="w-2/3" />
            <Skeleton className="w-full" />
          </div>
        ) : invoicesQuery.isError ? (
          <div role="alert">
            <EmptyState
              title="Factures indisponibles"
              description={getErrorMessage(invoicesQuery.error)}
              action={
                <Button variant="secondary" onClick={() => void invoicesQuery.refetch()}>
                  Réessayer
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {invoices.length === 0 ? (
              <EmptyState title="Aucune facture" description="Aucune facture n’a encore été émise pour cette réservation." />
            ) : (
              <ul>
                {invoices.map((invoice, index) => {
                  const status = getInvoiceStatus(invoice.status)
                  return (
                    <li key={invoice.id ?? `invoice-${index}`}>
                      <strong>{invoice.number ?? `Facture #${invoice.id ?? '—'}`}</strong>
                      {' — '}{formatPaymentAmount(invoice.total, payments[0]?.currency)}
                      {' — '}<Badge tone={status.tone}>{status.label}</Badge>
                      {' — '}{formatDate(invoice.issueDate)}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => downloadPdf(invoice)}
                        disabled={invoice.id === undefined || downloadInvoice.isPending}
                      >
                        Télécharger le PDF
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            {canManagePayments && invoices.length === 0 && (
              <Button
                onClick={() => createInvoice.mutate(reservationId)}
                disabled={createInvoice.isPending}
              >
                {createInvoice.isPending ? 'Génération…' : 'Générer une facture'}
              </Button>
            )}
          </>
        )}
        {createInvoice.error && <p role="alert">{getErrorMessage(createInvoice.error)}</p>}
        {downloadInvoice.error && <p role="alert">{getErrorMessage(downloadInvoice.error)}</p>}
      </Card>
    </>
  )
}

function localDate(daysFromToday = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function getProbabilityTone(probability: number): 'success' | 'warning' | 'danger' {
  if (probability < 0.3) return 'success'
  if (probability < 0.6) return 'warning'
  return 'danger'
}

function CancellationScore({ reservation }: { reservation: Reservation }) {
  const prediction = reservation.prediction

  if (prediction?.status === 'NOT_COMPUTED') {
    return <Badge tone="neutral">Non calculé</Badge>
  }

  const probability = prediction?.cancellationProbability
  if (probability === undefined || probability === null) return <>—</>

  return (
    <Badge tone={getProbabilityTone(probability)}>
      {new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })
        .format(probability)}
    </Badge>
  )
}

function PredictionFactorList({ prediction }: { prediction?: Prediction }) {
  const factors = (prediction?.topFactors ?? [])
    .filter((factor) => !isEstablishmentFactor(factor))
    .slice(0, 5)
  const maxImpact = Math.max(
    0,
    ...factors.map((factor) => getFactorImpactMagnitude(factor) ?? 0),
  )

  if (!factors.length) return <p>Aucun facteur disponible.</p>

  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {factors.map((factor, index) => {
        const label = getPredictionFactorLabel(factor)
        const impactMagnitude = getFactorImpactMagnitude(factor)
        const increasesRisk = factor.direction === 'INCREASES_RISK'
        const decreasesRisk = factor.direction === 'DECREASES_RISK'
        const directionLabel = increasesRisk
          ? 'Augmente le risque'
          : decreasesRisk
            ? 'Réduit le risque'
            : 'Sens non précisé'
        const tone = increasesRisk
          ? 'danger'
          : decreasesRisk
            ? 'success'
            : 'neutral'

        return (
          <li className="space-y-2" key={`${factor.feature ?? factor.label ?? 'facteur'}-${index}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{label}</span>
              <Badge aria-label={directionLabel} tone={tone}>
                {increasesRisk ? 'Augmente le risque' : decreasesRisk ? 'Réduit le risque' : 'Impact neutre'}
              </Badge>
            </div>
            {impactMagnitude !== undefined && (
              <ProgressBar
                label={`Importance du facteur : ${label}`}
                max={maxImpact || 1}
                tone={tone}
                value={impactMagnitude}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function ReservationsPage() {
  const { role } = useAuth()
  const canManageReservations =
    role === 'RECEPTIONIST' || role === 'MANAGER' || role === 'ADMIN'
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState<ReservationFilters>({})
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [cancellationTarget, setCancellationTarget] = useState<Reservation | null>(null)
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null)
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('')
  const [nightlyRate, setNightlyRate] = useState('')
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const reservationsQuery = useReservations(page, filters)
  const clientsQuery = useReservationClients()
  const roomTypesQuery = useReservationRoomTypes()
  const roomsQuery = useAvailableReservationRooms(
    selectedRoomTypeId ? Number(selectedRoomTypeId) : undefined,
  )
  const reservationQuery = useReservation(selectedReservation?.id)
  const createReservation = useCreateReservation()
  const cancelReservation = useCancelReservation()
  const recomputePrediction = useRecomputeReservationPrediction()

  const reservations = reservationsQuery.data?.content ?? []
  const clients = clientsQuery.data?.content ?? []
  const roomTypes = roomTypesQuery.data ?? []
  const rooms = roomsQuery.data?.content ?? []
  const totalPages = reservationsQuery.data?.totalPages ?? 0
  const selectedDetails = reservationQuery.data ?? selectedReservation

  function updateFilter<K extends keyof ReservationFilters>(
    key: K,
    value: ReservationFilters[K] | undefined,
  ) {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(0)
  }

  function openCreateDialog() {
    createReservation.reset()
    setSelectedRoomTypeId('')
    setNightlyRate('')
    setIsCreateOpen(true)
  }

  function closeCreateDialog() {
    if (createReservation.isPending) return
    setIsCreateOpen(false)
    createReservation.reset()
  }

  function openCancelDialog(reservation: Reservation) {
    if (reservation.id === undefined) return
    cancelReservation.reset()
    setCancellationTarget(reservation)
    setIsCancelOpen(true)
  }

  function closeCancelDialog() {
    if (cancelReservation.isPending) return
    setIsCancelOpen(false)
    setCancellationTarget(null)
    cancelReservation.reset()
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const clientId = Number(formData.get('clientId'))
    const roomTypeId = Number(formData.get('roomTypeId'))
    const roomIdValue = String(formData.get('roomId') ?? '')
    const request: ReservationRequest = {
      clientId,
      roomTypeId,
      checkInDate: String(formData.get('checkInDate') ?? ''),
      checkOutDate: String(formData.get('checkOutDate') ?? ''),
      adults: Number(formData.get('adults')),
      children: Number(formData.get('children')),
      babies: Number(formData.get('babies')),
      nightlyRate: Number(formData.get('nightlyRate')),
      mealPlan: String(formData.get('mealPlan')) as MealPlan,
      depositType: String(formData.get('depositType')) as DepositType,
      marketSegment: String(formData.get('marketSegment')) as MarketSegment,
      distributionChannel: String(formData.get('distributionChannel')) as DistributionChannel,
      customerType: String(formData.get('customerType')) as CustomerType,
      specialRequests: Number(formData.get('specialRequests')),
      parkingSpaces: Number(formData.get('parkingSpaces')),
    }

    if (roomIdValue) request.roomId = Number(roomIdValue)

    createReservation.mutate(request, {
      onSuccess: () => {
        setIsCreateOpen(false)
        createReservation.reset()
      },
    })
  }

  function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (cancellationTarget?.id === undefined) return

    const formData = new FormData(event.currentTarget)
    const reason = String(formData.get('reason') ?? '').trim()
    if (!reason) return

    cancelReservation.mutate(
      { id: cancellationTarget.id, reason },
      {
        onSuccess: () => {
          setIsCancelOpen(false)
          setCancellationTarget(null)
          cancelReservation.reset()
        },
      },
    )
  }

  const columns: DataTableColumn<Reservation>[] = [
    {
      key: 'reference',
      header: 'Référence',
      sortable: true,
      render: (value, reservation) => (
        canManageReservations ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedReservation(reservation)}
            disabled={reservation.id === undefined}
          >
            {String(value ?? `#${reservation.id ?? '—'}`)}
          </Button>
        ) : String(value ?? `#${reservation.id ?? '—'}`)
      ),
    },
    {
      key: 'client',
      header: 'Client',
      render: (_value, reservation) => (
        <>
          {getClientName(reservation.client)}
          {reservation.client?.country && (
            <small> — {getCountryName(reservation.client.country)}</small>
          )}
        </>
      ),
    },
    {
      key: 'roomType',
      header: 'Type de chambre',
      render: (_value, reservation) => reservation.roomType?.name ?? '—',
    },
    {
      key: 'checkInDate',
      header: 'Arrivée',
      sortable: true,
      render: (value) => formatDate(typeof value === 'string' ? value : undefined),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (_value, reservation) => (
        <Badge
          tone={
            reservation.status === 'CONFIRMED'
              ? 'success'
              : reservation.status === 'CANCELED' || reservation.status === 'NO_SHOW'
                ? 'danger'
                : 'neutral'
          }
        >
          {getStatusLabel(reservation.status)}
        </Badge>
      ),
    },
    {
      key: 'prediction',
      header: 'Score d’annulation',
      align: 'right',
      render: (_value, reservation) => (
        <CancellationScore reservation={reservation} />
      ),
    },
    {
      key: 'id',
      header: 'Actions',
      render: (_value, reservation) => (
        <div className="flex items-center justify-end gap-2">
          {canManageReservations && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedReservation(reservation)}
              disabled={reservation.id === undefined}
            >
              Détail
            </Button>
          )}
          {canManageReservations && reservation.status === 'CONFIRMED' && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => openCancelDialog(reservation)}
              disabled={cancelReservation.isPending}
            >
              Annuler
            </Button>
          )}
        </div>
      ),
    },
  ]

  useEffect(() => {
    if (reservationsQuery.data && page >= totalPages) {
      setPage(Math.max(0, totalPages - 1))
    }
  }, [page, reservationsQuery.data, totalPages])

  useEffect(() => {
    const error =
      reservationsQuery.error ??
      clientsQuery.error ??
      roomTypesQuery.error ??
      roomsQuery.error ??
      createReservation.error ??
      cancelReservation.error ??
      recomputePrediction.error
    setToastMessage(error ? getErrorMessage(error) : null)
  }, [
    reservationsQuery.error,
    clientsQuery.error,
    roomTypesQuery.error,
    roomsQuery.error,
    createReservation.error,
    cancelReservation.error,
    recomputePrediction.error,
  ])

  return (
    <section className="space-y-4">
      <PageHeader
        title="Réservations"
        description="Consultez et gérez les réservations de l’établissement."
        actions={
          canManageReservations && (
            <Button onClick={openCreateDialog}>Créer une réservation</Button>
          )
        }
      />

      {toastMessage && (
        <Toast
          message={toastMessage}
          tone="danger"
          duration={0}
          onClose={() => setToastMessage(null)}
        />
      )}

      <Card as="section" padding="sm">
        <div className="flex flex-wrap items-end gap-3">
        <Input
          label="Arrivée à partir du"
          type="date"
          className="h-10"
          wrapperClassName="min-w-40 flex-1"
          value={filters.arrivalFrom ?? ''}
          onChange={(event) =>
            updateFilter('arrivalFrom', event.currentTarget.value || undefined)
          }
        />
        <Input
          label="Arrivée jusqu’au"
          type="date"
          className="h-10"
          wrapperClassName="min-w-40 flex-1"
          value={filters.arrivalTo ?? ''}
          onChange={(event) =>
            updateFilter('arrivalTo', event.currentTarget.value || undefined)
          }
        />
        <Select
          label="Statut"
          className="h-10"
          wrapperClassName="min-w-40 flex-1"
          value={filters.status ?? ''}
          onChange={(event) =>
            updateFilter(
              'status',
              statuses.find((status) => status === event.currentTarget.value),
            )
          }
        >
          <option value="">Tous les statuts</option>
          {statuses.map((status) => (
            <option key={status} value={status}>{statusLabels[status]}</option>
          ))}
        </Select>
        <Select
          label="Niveau de risque"
          className="h-10"
          wrapperClassName="min-w-40 flex-1"
          value={filters.riskLevel ?? ''}
          onChange={(event) =>
            updateFilter(
              'riskLevel',
              riskLevels.find((level) => level === event.currentTarget.value),
            )
          }
        >
          <option value="">Tous les niveaux</option>
          {riskLevels.map((level) => (
            <option key={level} value={level}>{riskLabels[level]}</option>
          ))}
        </Select>
        <Select
          label="Client"
          className="h-10"
          wrapperClassName="min-w-48 flex-1"
          value={filters.clientId ?? ''}
          onChange={(event) =>
            updateFilter(
              'clientId',
              event.currentTarget.value ? Number(event.currentTarget.value) : undefined,
            )
          }
          disabled={clientsQuery.isPending || clients.length === 0}
        >
          <option value="">Tous les clients</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {getClientName(client)}
            </option>
          ))}
        </Select>
            <Button
              variant="secondary"
              className="h-10"
              onClick={() => {
                setFilters({})
                setPage(0)
              }}
              disabled={Object.values(filters).every((value) => value === undefined)}
            >
              Réinitialiser
            </Button>
        </div>

        {reservationsQuery.isError ? (
          <div role="alert">
            <EmptyState
              title="Réservations indisponibles"
              description={getErrorMessage(reservationsQuery.error)}
              action={
              <Button
                variant="secondary"
                onClick={() => void reservationsQuery.refetch()}
              >
                Réessayer
              </Button>
              }
            />
          </div>
        ) : (
            <>
              <DataTable
              columns={columns}
              data={reservations}
              loading={reservationsQuery.isPending}
              pageSize={RESERVATIONS_PAGE_SIZE}
              rowKey={(reservation, index) =>
                reservation.id ?? `${reservation.reference ?? 'reservation'}-${index}`
              }
              emptyMessage="Aucune réservation ne correspond à ces filtres."
              emptyState={
                <EmptyState
                  title="Aucune réservation"
                  description="Aucune réservation ne correspond aux critères sélectionnés."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFilters({})
                        setPage(0)
                      }}
                    >
                      Réinitialiser les filtres
                    </Button>
                  }
                />
              }
              caption="Liste des réservations"
            />
            {!reservationsQuery.isPending && totalPages > 1 && (
              <nav aria-label="Pagination des réservations">
                <Button
                  variant="secondary"
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  disabled={page === 0}
                >
                  Précédent
                </Button>
                <span className="text-sm text-[var(--color-text-muted)]">Page {page + 1} sur {totalPages}</span>
                <Button
                  variant="secondary"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages - 1, current + 1))
                  }
                  disabled={page + 1 >= totalPages}
                >
                  Suivant
                </Button>
              </nav>
            )}
          </>
        )}
      </Card>

      {isCreateOpen && canManageReservations && (
        <Dialog
          open={isCreateOpen}
          onClose={closeCreateDialog}
          title="Créer une réservation"
          description="Renseignez le séjour et les voyageurs."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={closeCreateDialog}
                disabled={createReservation.isPending}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                form="reservation-form"
                disabled={
                  createReservation.isPending ||
                  clientsQuery.isPending ||
                  roomTypesQuery.isPending
                }
              >
                {createReservation.isPending ? 'Enregistrement…' : 'Créer'}
              </Button>
            </>
          }
        >
          <form id="reservation-form" className="grid grid-cols-1 gap-4 lg:grid-cols-2" onSubmit={handleCreate}>
            <Field label="Client" id="reservationClient">
              <select id="reservationClient" className="ui-select h-10" name="clientId" required defaultValue="" disabled={clientsQuery.isPending}>
              <option value="" disabled>Sélectionner un client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {getClientName(client)}
                </option>
              ))}
              </select>
            </Field>
            <Field label="Type de chambre" id="reservationRoomType">
              <select
                id="reservationRoomType"
                className="ui-select h-10"
                name="roomTypeId"
                required
                value={selectedRoomTypeId}
                onChange={(event) => {
                  const roomTypeId = event.currentTarget.value
                  const roomType = roomTypes.find(
                    (item) => item.id === Number(roomTypeId),
                  )
                  setSelectedRoomTypeId(roomTypeId)
                  setNightlyRate(roomType ? String(roomType.baseRate) : '')
                }}
                disabled={roomTypesQuery.isPending}
              >
              <option value="">Sélectionner un type</option>
              {roomTypes.map((roomType) => (
                <option key={roomType.id} value={roomType.id}>
                  {roomType.name} — {formatPrice(roomType.baseRate)} / nuit
                </option>
              ))}
              </select>
            </Field>
            <Field label="Chambre" id="reservationRoom">
              <select id="reservationRoom" className="ui-select h-10" name="roomId" defaultValue="" disabled={!selectedRoomTypeId || roomsQuery.isPending}>
              <option value="">Aucune chambre attribuée</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.number}
                </option>
              ))}
              </select>
              <span className="ui-field__hint">L’attribution d’une chambre est facultative.</span>
            </Field>
            {roomsQuery.isError && (
              <p className="lg:col-span-2" role="alert">{getErrorMessage(roomsQuery.error)}</p>
            )}
            {clientsQuery.isError && (
              <p className="lg:col-span-2" role="alert">{getErrorMessage(clientsQuery.error)}</p>
            )}
            {roomTypesQuery.isError && (
              <p className="lg:col-span-2" role="alert">{getErrorMessage(roomTypesQuery.error)}</p>
            )}
            <Field label="Date d’arrivée" id="checkInDate">
              <input id="checkInDate" className="ui-input h-10" name="checkInDate" type="date" required min={localDate()} defaultValue={localDate(1)} />
            </Field>
            <Field label="Date de départ" id="checkOutDate">
              <input id="checkOutDate" className="ui-input h-10" name="checkOutDate" type="date" required min={localDate(2)} defaultValue={localDate(2)} />
            </Field>
            <Field label="Adultes" id="adults">
              <input id="adults" className="ui-input h-10" name="adults" type="number" min="1" step="1" required defaultValue="1" />
            </Field>
            <Field label="Enfants" id="children">
              <input id="children" className="ui-input h-10" name="children" type="number" min="0" step="1" required defaultValue="0" />
            </Field>
            <Field label="Bébés" id="babies">
              <input id="babies" className="ui-input h-10" name="babies" type="number" min="0" step="1" required defaultValue="0" />
            </Field>
            <Field label="Tarif par nuit" id="nightlyRate">
              <input
                id="nightlyRate"
                className="ui-input h-10"
                name="nightlyRate"
                type="number"
                min="0"
                step="0.01"
                required
                value={nightlyRate}
                onChange={(event) => setNightlyRate(event.currentTarget.value)}
              />
              <span className="ui-field__hint">Prérempli depuis le tarif de base du type de chambre.</span>
            </Field>
            <details className="lg:col-span-2">
              <summary>Options</summary>
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Field label="Formule repas" id="mealPlan">
                <select id="mealPlan" className="ui-select h-10" name="mealPlan" defaultValue="NO_MEAL">
                {mealPlans.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                </select>
              </Field>
              <Field label="Acompte" id="depositType">
                <select id="depositType" className="ui-select h-10" name="depositType" defaultValue="NO_DEPOSIT">
                {depositTypes.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                </select>
              </Field>
              <Field label="Segment de marché" id="marketSegment">
                <select id="marketSegment" className="ui-select h-10" name="marketSegment" defaultValue="DIRECT">
                {marketSegments.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                </select>
              </Field>
              <Field label="Canal de distribution" id="distributionChannel">
                <select id="distributionChannel" className="ui-select h-10" name="distributionChannel" defaultValue="DIRECT">
                {distributionChannels.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                </select>
              </Field>
              <Field label="Type de client" id="customerType">
                <select id="customerType" className="ui-select h-10" name="customerType" defaultValue="TRANSIENT">
                {customerTypes.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                </select>
              </Field>
              <Field label="Demandes spéciales" id="specialRequests">
                <input id="specialRequests" className="ui-input h-10" name="specialRequests" type="number" min="0" step="1" required defaultValue="0" />
              </Field>
              <Field label="Places de parking" id="parkingSpaces">
                <input id="parkingSpaces" className="ui-input h-10" name="parkingSpaces" type="number" min="0" step="1" required defaultValue="0" />
              </Field>
              </div>
            </details>
            {createReservation.error && (
              <p className="lg:col-span-2" role="alert">{getErrorMessage(createReservation.error)}</p>
            )}
          </form>
        </Dialog>
      )}

      {isCancelOpen && cancellationTarget && canManageReservations && (
        <Dialog
          open={isCancelOpen}
          onClose={closeCancelDialog}
          title="Confirmer l’annulation"
          description={`La réservation ${cancellationTarget.reference ?? ''} sera annulée.`}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={closeCancelDialog}
                disabled={cancelReservation.isPending}
              >
                Retour
              </Button>
              <Button
                type="submit"
                form="cancel-reservation-form"
                variant="danger"
                disabled={cancelReservation.isPending}
              >
                {cancelReservation.isPending ? 'Annulation…' : 'Confirmer l’annulation'}
              </Button>
            </>
          }
        >
          <form id="cancel-reservation-form" onSubmit={handleCancel}>
            <Field label="Motif de l’annulation" id="cancelReason">
              <input id="cancelReason" className="ui-input h-10" name="reason" type="text" required autoFocus />
            </Field>
            {cancelReservation.error && (
              <p role="alert">{getErrorMessage(cancelReservation.error)}</p>
            )}
          </form>
        </Dialog>
      )}

      <Drawer
        open={selectedReservation !== null}
        onClose={() => setSelectedReservation(null)}
        title="Détail de la réservation"
      >
        {reservationQuery.isPending ? (
          <div className="space-y-4" role="status" aria-label="Chargement de la réservation" aria-busy="true">
            {[1, 2, 3].map((item) => (
              <Card as="section" key={item}>
                <Skeleton className="mb-4 w-1/2" height={20} />
                <div className="space-y-3">
                  <Skeleton className="w-full" />
                  <Skeleton className="w-3/4" />
                  <Skeleton className="w-2/3" />
                </div>
              </Card>
            ))}
          </div>
        ) : reservationQuery.isError ? (
          <div role="alert">
            <EmptyState
              title="Détail indisponible"
              description={getErrorMessage(reservationQuery.error)}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void reservationQuery.refetch()}
                >
                  Réessayer
                </Button>
              }
            />
          </div>
        ) : selectedDetails ? (
          <div className="space-y-4">
            <Card as="section">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mb-1 text-sm text-[var(--color-text-muted)]">Réservation</p>
                  <h3 className="mb-0">{selectedDetails.reference ?? `#${selectedDetails.id ?? '—'}`}</h3>
                </div>
                <Badge
                  tone={
                    selectedDetails.status === 'CONFIRMED'
                      ? 'success'
                      : selectedDetails.status === 'CANCELED' || selectedDetails.status === 'NO_SHOW'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {getStatusLabel(selectedDetails.status)}
                </Badge>
              </div>
            </Card>
            <Card as="section">
              <h3 className="mb-4">Séjour</h3>
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-[var(--color-text-muted)]">Dates</dt><dd className="m-0 font-medium">{formatDate(selectedDetails.checkInDate)} – {formatDate(selectedDetails.checkOutDate)}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Type de chambre</dt><dd className="m-0 font-medium">{selectedDetails.roomType?.name ?? '—'}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Chambre</dt><dd className="m-0 font-medium">{selectedDetails.room?.number ?? 'Non attribuée'}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Voyageurs</dt><dd className="m-0 font-medium">{selectedDetails.adults} adulte(s), {selectedDetails.children} enfant(s), {selectedDetails.babies} bébé(s)</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Tarif par nuit</dt><dd className="m-0 font-medium">{formatPrice(selectedDetails.nightlyRate)}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Total</dt><dd className="m-0 font-medium">{formatPrice(selectedDetails.totalPrice)}</dd></div>
              </dl>
            </Card>
            <Card as="section">
              <h3 className="mb-4">Client</h3>
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-[var(--color-text-muted)]">Nom</dt><dd className="m-0 font-medium">{getClientName(selectedDetails.client)}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Pays de résidence</dt><dd className="m-0 font-medium">{selectedDetails.client?.country ? getCountryName(selectedDetails.client.country) : '—'}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">E-mail</dt><dd className="m-0 font-medium">{selectedDetails.client?.email ?? '—'}</dd></div>
                <div><dt className="text-[var(--color-text-muted)]">Téléphone</dt><dd className="m-0 font-medium">{selectedDetails.client?.phone ?? '—'}</dd></div>
              </dl>
            </Card>
            {canManageReservations && selectedDetails.id !== undefined && (
              <ReservationPayments
                reservationId={selectedDetails.id}
                canManagePayments={canManageReservations}
              />
            )}
            <Card as="section">
              <h3 className="mb-4">Score d’annulation</h3>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="mb-1 text-sm text-[var(--color-text-muted)]">Probabilité calculée</p>
                  <strong className="text-xl"><CancellationScore reservation={selectedDetails} /></strong>
                </div>
                {selectedDetails.prediction?.riskLevel && (
                  <Badge
                    tone={
                      selectedDetails.prediction.riskLevel === 'HIGH'
                        ? 'danger'
                        : selectedDetails.prediction.riskLevel === 'MEDIUM'
                          ? 'warning'
                          : 'success'
                    }
                  >
                    Risque {riskLabels[selectedDetails.prediction.riskLevel].toLowerCase()}
                  </Badge>
                )}
              </div>
              {typeof selectedDetails.prediction?.cancellationProbability === 'number' && (
                <ProgressBar
                  label="Probabilité d’annulation"
                  max={1}
                  value={selectedDetails.prediction.cancellationProbability}
                  tone={
                    selectedDetails.prediction.cancellationProbability < 0.3
                      ? 'success'
                      : selectedDetails.prediction.cancellationProbability < 0.6
                        ? 'neutral'
                        : 'danger'
                  }
                />
              )}
              {selectedDetails.prediction?.computedAt && (
                <p className="mt-3 text-sm text-[var(--color-text-muted)]">
                  Calculé le{' '}
                  {new Intl.DateTimeFormat('fr-FR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(selectedDetails.prediction.computedAt))}
                </p>
              )}
              <h4 className="mt-5">Principaux facteurs d’influence</h4>
              <PredictionFactorList prediction={selectedDetails.prediction} />
              {recomputePrediction.error && (
                <p role="alert">{getErrorMessage(recomputePrediction.error)}</p>
              )}
            </Card>
            {(canManageReservations && selectedDetails.id !== undefined) && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-border)] pt-4">
                <Button
                  variant="secondary"
                  onClick={() => {
                    const id = selectedDetails.id
                    if (id !== undefined) recomputePrediction.mutate(id)
                  }}
                  disabled={recomputePrediction.isPending}
                >
                  {recomputePrediction.isPending
                    ? 'Recalcul en cours…'
                    : 'Recalculer le score'}
                </Button>
                {selectedDetails.status === 'CONFIRMED' && (
                <Button
                  variant="danger"
                  onClick={() => openCancelDialog(selectedDetails)}
                >
                  Annuler cette réservation
                </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            title="Aucune réservation sélectionnée"
            description="Sélectionnez une réservation dans la liste pour consulter ses détails."
          />
        )}
      </Drawer>
    </section>
  )
}
