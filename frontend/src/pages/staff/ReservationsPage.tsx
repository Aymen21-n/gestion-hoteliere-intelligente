import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/useAuth'
import { ApiRequestError } from '@/api'
import type { components } from '@/api/schema'
import { getCountryName } from '@/constants/countries'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  Drawer,
  Input,
  PageHeader,
  ProgressBar,
  Select,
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

  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(value)
}

function formatMad(value?: number | null): string {
  if (value === undefined || value === null) return '—'

  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'MAD',
  }).format(value)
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
      <h4>Paiement #{payment.id ?? '—'}</h4>
      <p><strong>Montant :</strong> {formatMad(payment.amount)}</p>
      <p><strong>Moyen :</strong> {payment.method ?? '—'}</p>
      <p><strong>Option :</strong> {payment.paymentOption === 'DEPOSIT' ? 'Acompte' : payment.paymentOption === 'FULL' ? 'Totalité' : '—'}</p>
      <p><strong>Date :</strong> {formatDateTime(payment.createdAt)}</p>
      <p><strong>Statut :</strong> <Badge tone={status.tone}>{status.label}</Badge></p>

      <h5>Remboursements</h5>
      {refundsQuery.isPending ? (
        <p role="status">Chargement des remboursements…</p>
      ) : refundsQuery.isError ? (
        <div role="alert">
          <p>{getErrorMessage(refundsQuery.error)}</p>
          <Button variant="secondary" onClick={() => void refundsQuery.refetch()}>
            Réessayer
          </Button>
        </div>
      ) : refundsQuery.data.length === 0 ? (
        <p>Aucun remboursement.</p>
      ) : (
        <ul>
          {refundsQuery.data.map((refund) => {
            const refundStatus = getRefundStatus(refund.status)
            return (
              <li key={refund.id ?? `${refund.createdAt}-${refund.amount}`}>
                {formatMad(refund.amount)} — {refund.reason ?? 'Motif non renseigné'} —{' '}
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
          <Button
            variant="danger"
            onClick={() => setIsRefundOpen(true)}
            disabled={refundPayment.isPending}
          >
            Rembourser
          </Button>
        )}

      {isRefundOpen && canManagePayments && (
        <Dialog
          open={isRefundOpen}
          onClose={() => {
            if (!refundPayment.isPending) setIsRefundOpen(false)
          }}
          title="Confirmer le remboursement"
          description={`Montant du paiement concerné : ${formatMad(payment.amount)}. Le montant remboursable est calculé par l’API.`}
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
            <Input label="Motif du remboursement" name="reason" required autoFocus />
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
          <p role="status">Chargement des paiements…</p>
        ) : paymentsQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(paymentsQuery.error)}</p>
            <Button variant="secondary" onClick={() => void paymentsQuery.refetch()}>
              Réessayer
            </Button>
          </div>
        ) : (
          <>
            <p><strong>Total TTC :</strong> {formatMad(summary?.totalTtc)}</p>
            <p><strong>Déjà payé :</strong> {formatMad(summary?.alreadyPaid)}</p>
            <p><strong>Solde restant :</strong> {formatMad(summary?.remaining)}</p>
            {payments.length === 0 ? (
              <p>Aucun paiement enregistré pour cette réservation.</p>
            ) : (
              <div>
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
          <p role="status">Chargement des factures…</p>
        ) : invoicesQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(invoicesQuery.error)}</p>
            <Button variant="secondary" onClick={() => void invoicesQuery.refetch()}>
              Réessayer
            </Button>
          </div>
        ) : (
          <>
            {invoices.length === 0 ? (
              <p>Aucune facture pour cette réservation.</p>
            ) : (
              <ul>
                {invoices.map((invoice, index) => {
                  const status = getInvoiceStatus(invoice.status)
                  return (
                    <li key={invoice.id ?? `invoice-${index}`}>
                      <strong>{invoice.number ?? `Facture #${invoice.id ?? '—'}`}</strong>
                      {' — '}{formatMad(invoice.total)}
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
    <ul>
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
          <li key={`${factor.feature ?? factor.label ?? 'facteur'}-${index}`}>
            <span>{label}</span>{' '}
            <Badge aria-label={directionLabel} tone={tone}>
              <span aria-hidden="true">
                {increasesRisk ? '↑' : decreasesRisk ? '↓' : '→'}
              </span>
            </Badge>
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
      render: (_value, reservation) => (
        <CancellationScore reservation={reservation} />
      ),
    },
    {
      key: 'id',
      header: 'Actions',
      render: (_value, reservation) => (
        <>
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
        </>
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
    <section>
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

      <Card as="section">
        <Input
          label="Arrivée à partir du"
          type="date"
          value={filters.arrivalFrom ?? ''}
          onChange={(event) =>
            updateFilter('arrivalFrom', event.currentTarget.value || undefined)
          }
        />
        <Input
          label="Arrivée jusqu’au"
          type="date"
          value={filters.arrivalTo ?? ''}
          onChange={(event) =>
            updateFilter('arrivalTo', event.currentTarget.value || undefined)
          }
        />
        <Select
          label="Statut"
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

        {reservationsQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(reservationsQuery.error)}</p>
            <Button
              variant="secondary"
              onClick={() => void reservationsQuery.refetch()}
            >
              Réessayer
            </Button>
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
                <span>Page {page + 1} sur {totalPages}</span>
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
          <form id="reservation-form" onSubmit={handleCreate}>
            <Select
              label="Client"
              name="clientId"
              required
              defaultValue=""
              disabled={clientsQuery.isPending}
            >
              <option value="" disabled>Sélectionner un client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {getClientName(client)}
                </option>
              ))}
            </Select>
            <Select
              label="Type de chambre"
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
            </Select>
            <Select
              label="Chambre"
              name="roomId"
              defaultValue=""
              disabled={!selectedRoomTypeId || roomsQuery.isPending}
              hint="L’attribution d’une chambre est facultative."
            >
              <option value="">Aucune chambre attribuée</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.number}
                </option>
              ))}
            </Select>
            {roomsQuery.isError && (
              <p role="alert">{getErrorMessage(roomsQuery.error)}</p>
            )}
            {clientsQuery.isError && (
              <p role="alert">{getErrorMessage(clientsQuery.error)}</p>
            )}
            {roomTypesQuery.isError && (
              <p role="alert">{getErrorMessage(roomTypesQuery.error)}</p>
            )}
            <Input label="Date d’arrivée" name="checkInDate" type="date" required min={localDate()} defaultValue={localDate(1)} />
            <Input label="Date de départ" name="checkOutDate" type="date" required min={localDate(2)} defaultValue={localDate(2)} />
            <Input label="Adultes" name="adults" type="number" min="1" step="1" required defaultValue="1" />
            <Input label="Enfants" name="children" type="number" min="0" step="1" required defaultValue="0" />
            <Input label="Bébés" name="babies" type="number" min="0" step="1" required defaultValue="0" />
            <Input
              label="Tarif par nuit"
              name="nightlyRate"
              type="number"
              min="0"
              step="0.01"
              required
              value={nightlyRate}
              onChange={(event) => setNightlyRate(event.currentTarget.value)}
              hint="Prérempli depuis le tarif de base du type de chambre."
            />
            <details>
              <summary>Options</summary>
              <Select label="Formule repas" name="mealPlan" defaultValue="NO_MEAL">
                {mealPlans.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Select label="Acompte" name="depositType" defaultValue="NO_DEPOSIT">
                {depositTypes.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Select label="Segment de marché" name="marketSegment" defaultValue="DIRECT">
                {marketSegments.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Select label="Canal de distribution" name="distributionChannel" defaultValue="DIRECT">
                {distributionChannels.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Select label="Type de client" name="customerType" defaultValue="TRANSIENT">
                {customerTypes.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Input label="Demandes spéciales" name="specialRequests" type="number" min="0" step="1" required defaultValue="0" />
              <Input label="Places de parking" name="parkingSpaces" type="number" min="0" step="1" required defaultValue="0" />
            </details>
            {createReservation.error && (
              <p role="alert">{getErrorMessage(createReservation.error)}</p>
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
            <Input
              label="Motif de l’annulation"
              name="reason"
              type="text"
              required
              autoFocus
            />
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
          <p>Chargement de la réservation…</p>
        ) : reservationQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(reservationQuery.error)}</p>
            <Button
              variant="secondary"
              onClick={() => void reservationQuery.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : selectedDetails ? (
          <>
            <Card as="section">
              <h3>{selectedDetails.reference ?? `Réservation #${selectedDetails.id ?? '—'}`}</h3>
              <p><strong>Statut :</strong> {getStatusLabel(selectedDetails.status)}</p>
              <p><strong>Client :</strong> {getClientName(selectedDetails.client)}</p>
              <p><strong>Pays de résidence :</strong> {getCountryName(selectedDetails.client?.country ?? '')}</p>
              <p><strong>Type de chambre :</strong> {selectedDetails.roomType?.name ?? '—'}</p>
              <p><strong>Chambre :</strong> {selectedDetails.room?.number ?? 'Non attribuée'}</p>
              <p><strong>Séjour :</strong> {formatDate(selectedDetails.checkInDate)} – {formatDate(selectedDetails.checkOutDate)}</p>
              <p><strong>Voyageurs :</strong> {selectedDetails.adults} adulte(s), {selectedDetails.children} enfant(s), {selectedDetails.babies} bébé(s)</p>
              <p><strong>Tarif par nuit :</strong> {formatPrice(selectedDetails.nightlyRate)}</p>
              <p><strong>Total :</strong> {formatPrice(selectedDetails.totalPrice)}</p>
            </Card>
            {canManageReservations && selectedDetails.id !== undefined && (
              <ReservationPayments
                reservationId={selectedDetails.id}
                canManagePayments={canManageReservations}
              />
            )}
            <Card as="section">
              <h3>Score d’annulation</h3>
              <p><CancellationScore reservation={selectedDetails} /></p>
              {selectedDetails.prediction?.riskLevel && (
                <p>
                  <strong>Niveau de risque :</strong>{' '}
                  {riskLabels[selectedDetails.prediction.riskLevel]}
                </p>
              )}
              {selectedDetails.prediction?.computedAt && (
                <p>
                  <strong>Calculé le :</strong>{' '}
                  {new Intl.DateTimeFormat('fr-FR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(selectedDetails.prediction.computedAt))}
                </p>
              )}
              <h4>Principaux facteurs d’influence</h4>
              <PredictionFactorList prediction={selectedDetails.prediction} />
              {canManageReservations && selectedDetails.id !== undefined && (
                <Button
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
              )}
              {recomputePrediction.error && (
                <p role="alert">{getErrorMessage(recomputePrediction.error)}</p>
              )}
            </Card>
            {canManageReservations && selectedDetails.status === 'CONFIRMED' && (
              <Button
                variant="danger"
                onClick={() => openCancelDialog(selectedDetails)}
              >
                Annuler cette réservation
              </Button>
            )}
          </>
        ) : (
          <p>Aucune réservation sélectionnée.</p>
        )}
      </Drawer>
    </section>
  )
}
