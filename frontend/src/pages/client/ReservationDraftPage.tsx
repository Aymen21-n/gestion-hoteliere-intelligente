import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  CalendarDays,
  Check,
  CircleCheck,
  Download,
  Minus,
  Plus,
  Search,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiRequestError } from '@/api'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import {
  useConfirmMyPayment,
  useCreateMyPayment,
  useCreateMyReservation,
  useMyInvoicePdf,
  useMyInvoices,
  type ClientInvoice,
  type ClientPayment,
  type ClientReservation,
  type PaymentOption,
} from '@/hooks/useClientBooking'

type BookingStep = 1 | 2 | 3 | 4

const bookingSteps = [
  { number: 1, label: 'Séjour' },
  { number: 2, label: 'Paiement' },
  { number: 3, label: 'Confirmation' },
] as const

function formatPrice(value: number | undefined, currency?: string | null) {
  if (value === undefined) return 'Non communiqué'
  return formatCurrency(value, currency)
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function getNights(checkIn: string, checkOut: string) {
  const start = Date.parse(`${checkIn}T00:00:00Z`)
  const end = Date.parse(`${checkOut}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.round((end - start) / 86_400_000)
}

function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 19)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}

function getErrorTitle(error: unknown) {
  if (!(error instanceof ApiRequestError)) return 'La demande n’a pas abouti.'

  switch (error.status) {
    case 400:
      return 'Les informations saisies sont invalides (400).'
    case 404:
      return 'La réservation, le paiement ou la ressource est introuvable (404).'
    case 409:
      return 'Cette action est en conflit avec l’état actuel (409).'
    default:
      return error.status > 0
        ? `Le serveur a refusé la demande (${error.status}).`
        : 'La communication avec le serveur a échoué.'
  }
}

function ApiErrorAlert({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  if (!error) return null

  const message =
    error instanceof Error
      ? error.message
      : 'Veuillez réessayer dans quelques instants.'
  const fieldErrors =
    error instanceof ApiRequestError
      ? error.fieldErrors?.filter(
          (fieldError) => fieldError.field || fieldError.message,
        )
      : undefined

  return (
    <div
      className="space-y-2 border-l-4 p-4"
      style={{ borderLeftColor: 'var(--color-chart-3)' }}
      role="alert"
      aria-live="assertive"
    >
      <Badge tone="danger">{getErrorTitle(error)}</Badge>
      <p>{message}</p>
      {fieldErrors && fieldErrors.length > 0 && (
        <ul className="list-inside list-disc">
          {fieldErrors.map((fieldError, index) => (
            <li key={`${fieldError.field ?? 'champ'}-${index}`}>
              {fieldError.field && <strong>{fieldError.field} : </strong>}
              {fieldError.message}
            </li>
          ))}
        </ul>
      )}
      {onRetry && (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  )
}

function SummaryItem({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
        {label}
      </dt>
      <dd className="mt-1 break-words font-medium">{children}</dd>
    </div>
  )
}

function getInvoiceFilename(invoice: ClientInvoice) {
  const number = invoice.number?.replace(/[^a-zA-Z0-9_-]/g, '') || 'facture'
  return `${number}.pdf`
}

export default function ReservationDraftPage() {
  const [searchParams] = useSearchParams()
  const roomTypeIdValue = searchParams.get('roomTypeId')
  const roomTypeId = roomTypeIdValue ? Number(roomTypeIdValue) : Number.NaN
  const checkIn = searchParams.get('checkIn')
  const checkOut = searchParams.get('checkOut')
  const guestCountValue = searchParams.get('guests')
  const guestCount = guestCountValue ? Number(guestCountValue) : Number.NaN
  const roomCapacityValue = searchParams.get('roomCapacity')
  const parsedRoomCapacity = roomCapacityValue ? Number(roomCapacityValue) : Number.NaN
  const roomCapacity =
    Number.isInteger(parsedRoomCapacity) && parsedRoomCapacity > 0
      ? parsedRoomCapacity
      : guestCount
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const createReservation = useCreateMyReservation()
  const createPayment = useCreateMyPayment()
  const confirmPayment = useConfirmMyPayment()
  const invoicePdf = useMyInvoicePdf()
  const idempotencyKey = useRef<string | null>(null)
  const [step, setStep] = useState<BookingStep>(1)
  const [reservation, setReservation] = useState<ClientReservation | null>(null)
  const [payment, setPayment] = useState<ClientPayment | null>(null)
  const [paymentOption, setPaymentOption] = useState<PaymentOption>('FULL')
  const [adults, setAdults] = useState(() => Math.min(guestCount, roomCapacity))
  const [children, setChildren] = useState(0)
  const [cardNumber, setCardNumber] = useState('')
  const [cardError, setCardError] = useState('')
  const [gatewayError, setGatewayError] = useState('')

  const roomName = searchParams.get('roomName') || 'Chambre sélectionnée'
  const estimatedTotalValue = searchParams.get('estimatedTotal')
  const estimatedTotal =
    estimatedTotalValue && Number.isFinite(Number(estimatedTotalValue))
      ? Number(estimatedTotalValue)
      : undefined
  const hasReservationDetails = Boolean(
    Number.isInteger(roomTypeId) &&
      roomTypeId > 0 &&
      checkIn &&
      checkOut &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkIn) &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkOut) &&
      checkOut > checkIn &&
      Number.isInteger(guestCount) &&
      guestCount > 0,
  )
  const isGuestCountValid =
    Number.isInteger(adults) &&
    adults >= 1 &&
    Number.isInteger(children) &&
    children >= 0 &&
    adults + children <= roomCapacity
  const nights =
    checkIn && checkOut ? getNights(checkIn, checkOut) : 0
  const invoices = useMyInvoices(step === 4 && reservation?.id !== undefined)
  const invoice = invoices.data?.find(
    (item) => item.reservationId === reservation?.id,
  )

  function submitReservation() {
    if (
      !hasReservationDetails ||
      !isGuestCountValid ||
      !checkIn ||
      !checkOut
    ) return

    createReservation.mutate(
      {
        roomTypeId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        adults,
        children,
      },
      {
        onSuccess: (createdReservation) => {
          setReservation(createdReservation)
          setStep(2)
        },
      },
    )
  }

  function handleCreateReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitReservation()
  }

  function submitPayment() {
    if (reservation?.id === undefined) return

    idempotencyKey.current ??= crypto.randomUUID()
    createPayment.mutate(
      {
        reservationId: reservation.id,
        paymentOption,
        idempotencyKey: idempotencyKey.current,
      },
      {
        onSuccess: (createdPayment) => {
          setPayment(createdPayment)
          idempotencyKey.current = null
          setStep(3)
        },
      },
    )
  }

  function handleCreatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitPayment()
  }

  function submitConfirmation() {
    const digits = cardNumber.replace(/\D/g, '')
    if (digits.length < 12 || digits.length > 19) {
      setCardError('Saisissez un numéro de carte de test de 12 à 19 chiffres.')
      return
    }
    if (payment?.id === undefined) return

    setCardError('')
    setGatewayError('')
    confirmPayment.mutate(
      { paymentId: payment.id, testCardNumber: digits },
      {
        onSuccess: (confirmedPayment) => {
          setPayment(confirmedPayment)
          setCardNumber('')
          if (confirmedPayment.status !== 'SUCCEEDED') {
            setGatewayError(
              'La passerelle simulée n’a pas confirmé le paiement. Vérifiez le numéro de test ou réessayez.',
            )
            return
          }
          setStep(4)
        },
      },
    )
  }

  function handleConfirmPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitConfirmation()
  }

  function handleDownloadInvoice() {
    if (invoice?.id === undefined) return

    invoicePdf.mutate(invoice.id, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = getInvoiceFilename(invoice)
        document.body.append(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      },
    })
  }

  function handlePaymentOptionChange(value: PaymentOption) {
    setPaymentOption(value)
    idempotencyKey.current = null
  }

  const summaryTotal =
    payment?.totalTtc ?? reservation?.totalPrice ?? estimatedTotal
  const summaryTotalLabel = payment
    ? 'Total TTC'
    : reservation
      ? 'Séjour hors taxes'
      : 'Total estimé'

  return (
    <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-8">
      <PageHeader
        eyebrow="ESPACE CLIENT"
        title={step === 4 ? 'Votre séjour est confirmé' : 'Votre réservation'}
        description="Suivez les étapes pour confirmer votre séjour en toute simplicité."
      />

      {hasReservationDetails && (
        <Card padding="md" className="mb-6">
          <ol
            className="flex items-center"
            aria-label="Étapes de réservation"
          >
            {bookingSteps.map((bookingStep, index) => {
              const isComplete = step === 4 || step > bookingStep.number
              const isActive =
                step === bookingStep.number || (step === 4 && index === 2)

              return (
                <li
                  key={bookingStep.number}
                  className={`flex min-w-0 items-center ${
                    index < bookingSteps.length - 1 ? 'flex-1' : ''
                  }`}
                  aria-current={isActive ? 'step' : undefined}
                >
                  {isComplete ? (
                    <Badge
                      tone="success"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full p-0"
                      aria-label={`Étape ${bookingStep.number} terminée`}
                    >
                      <Check size={17} aria-hidden="true" />
                    </Badge>
                  ) : isActive ? (
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                      style={{
                        backgroundColor: 'var(--color-chart-1)',
                        color: 'var(--color-text)',
                      }}
                    >
                      {bookingStep.number}
                    </span>
                  ) : (
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-full border border-current/20 text-sm"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {bookingStep.number}
                    </span>
                  )}
                  <span
                    className={`ml-2 truncate text-sm ${
                      isActive
                        ? 'font-semibold'
                        : 'hidden sm:inline'
                    }`}
                    style={
                      isActive
                        ? { color: 'var(--color-chart-1)' }
                        : { color: 'var(--color-text-muted)' }
                    }
                  >
                    {bookingStep.label}
                  </span>
                  {index < bookingSteps.length - 1 && (
                    <span
                      className="mx-3 min-w-3 flex-1 border-t"
                      style={{
                        borderColor: isComplete
                          ? 'var(--color-chart-1)'
                          : 'color-mix(in srgb, var(--color-text) 18%, transparent)',
                      }}
                      aria-hidden="true"
                    />
                  )}
                </li>
              )
            })}
          </ol>
        </Card>
      )}

      {!hasReservationDetails ? (
        <Card padding="lg" className="mx-auto max-w-2xl text-center">
          <EmptyState
            icon={<Search size={30} />}
            title="Votre recherche n’est plus disponible"
            description="Les informations de la recherche sont incomplètes ou invalides. Relancez une recherche pour choisir une chambre et préparer votre séjour."
            action={
              <Button type="button" onClick={() => navigate('/client')}>
                <Search size={17} aria-hidden="true" /> Rechercher une chambre
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.8fr)]">
          <aside className="order-first lg:order-2 lg:sticky lg:top-6">
            <Card padding="md" aria-label="Récapitulatif du séjour">
              <div className="mb-5 flex items-center gap-2">
                <CalendarDays size={19} aria-hidden="true" />
                <h2 className="text-lg font-semibold">Votre séjour</h2>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
                <SummaryItem label="Type de chambre">{roomName}</SummaryItem>
                <SummaryItem label="Personnes">
                  {adults} adulte{adults > 1 ? 's' : ''}, {children} enfant
                  {children > 1 ? 's' : ''}
                </SummaryItem>
                <SummaryItem label="Arrivée">
                  {checkIn ? formatDate(checkIn) : '—'}
                </SummaryItem>
                <SummaryItem label="Départ">
                  {checkOut ? formatDate(checkOut) : '—'}
                </SummaryItem>
                <SummaryItem label="Durée">
                  {nights} nuit{nights > 1 ? 's' : ''}
                </SummaryItem>
              </dl>
              <div
                className="mt-5 flex items-end justify-between gap-4 border-t pt-4"
                style={{
                  borderColor:
                    'color-mix(in srgb, var(--color-text) 18%, transparent)',
                }}
              >
                <div>
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    {summaryTotalLabel}
                  </p>
                  <p className="mt-1 text-2xl font-semibold">
                    {formatPrice(summaryTotal, payment?.currency)}
                  </p>
                </div>
                {payment && <Badge tone="success">Paiement confirmé</Badge>}
              </div>
            </Card>
          </aside>

          <div className="order-last min-w-0 lg:order-1">
            {step === 1 && (
              <Card padding="lg">
                <div className="mb-6">
                  <p
                    className="text-sm font-medium"
                    style={{ color: 'var(--color-chart-1)' }}
                  >
                    ÉTAPE 1
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold">
                    Récapitulatif de votre séjour
                  </h2>
                  <p className="mt-2" style={{ color: 'var(--color-text-muted)' }}>
                    Vérifiez les détails avant de créer votre réservation.
                  </p>
                </div>

                <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
                  <SummaryItem label="Type de chambre">{roomName}</SummaryItem>
                  <SummaryItem label="Personnes">
                    {adults} adulte{adults > 1 ? 's' : ''}, {children} enfant
                    {children > 1 ? 's' : ''}
                  </SummaryItem>
                  <SummaryItem label="Arrivée">
                    {checkIn ? formatDate(checkIn) : '—'}
                  </SummaryItem>
                  <SummaryItem label="Départ">
                    {checkOut ? formatDate(checkOut) : '—'}
                  </SummaryItem>
                  <SummaryItem label="Durée">
                    {nights} nuit{nights > 1 ? 's' : ''}
                  </SummaryItem>
                  <SummaryItem label="Estimation issue des disponibilités">
                    {formatPrice(estimatedTotal)}
                  </SummaryItem>
                </dl>
                <p
                  className="mt-6 text-sm"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Cette estimation reste celle des disponibilités. Le prix définitif sera confirmé
                  à la création.
                </p>

                <form className="mt-6 space-y-4" onSubmit={handleCreateReservation}>
                  <fieldset
                    className="space-y-4"
                    disabled={createReservation.isPending}
                  >
                    <legend className="font-medium">
                      Voyageurs (capacité : {roomCapacity} personne
                      {roomCapacity > 1 ? 's' : ''})
                    </legend>
                    {[
                      {
                        label: 'Adultes',
                        value: adults,
                        decrease: () =>
                          setAdults((count) => Math.max(1, count - 1)),
                        increase: () => setAdults((count) => count + 1),
                        canDecrease: adults > 1,
                      },
                      {
                        label: 'Enfants',
                        value: children,
                        decrease: () =>
                          setChildren((count) => Math.max(0, count - 1)),
                        increase: () => setChildren((count) => count + 1),
                        canDecrease: children > 0,
                      },
                    ].map((traveler) => (
                      <div
                        key={traveler.label}
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="font-medium">{traveler.label}</span>
                        <div className="flex items-center gap-3">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label={`Diminuer le nombre de ${traveler.label.toLowerCase()}`}
                            disabled={!traveler.canDecrease}
                            onClick={traveler.decrease}
                          >
                            <Minus size={16} aria-hidden="true" />
                          </Button>
                          <span
                            className="min-w-6 text-center font-semibold"
                            aria-live="polite"
                          >
                            {traveler.value}
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label={`Augmenter le nombre de ${traveler.label.toLowerCase()}`}
                            disabled={adults + children >= roomCapacity}
                            onClick={traveler.increase}
                          >
                            <Plus size={16} aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </fieldset>
                  <ApiErrorAlert
                    error={createReservation.error}
                    onRetry={submitReservation}
                  />
                  <div className="flex flex-wrap justify-end gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => navigate('/client')}
                    >
                      <Search size={17} aria-hidden="true" />
                      Modifier la recherche
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        createReservation.isPending || !isGuestCountValid
                      }
                      aria-busy={createReservation.isPending}
                    >
                      {createReservation.isPending
                        ? 'Confirmation…'
                        : 'Confirmer la réservation'}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {step === 2 && reservation && (
              <Card padding="lg">
                <div
                  className="mb-6 space-y-4 border-b pb-5"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--color-text) 18%, transparent)',
                  }}
                >
                  <Badge tone="success">Réservation créée</Badge>
                  <div>
                    <p
                      className="text-sm"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      Référence de réservation
                    </p>
                    <p className="mt-1 text-2xl font-semibold">
                      {reservation.reference ?? reservation.id}
                    </p>
                  </div>
                </div>

                <div className="mb-6">
                  <p
                    className="text-sm font-medium"
                    style={{ color: 'var(--color-chart-1)' }}
                  >
                    ÉTAPE 2
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold">
                    Choisissez votre paiement
                  </h2>
                  <p className="mt-2" style={{ color: 'var(--color-text-muted)' }}>
                    Séjour hors taxes calculé par le serveur :{' '}
                    <strong>{formatPrice(reservation.totalPrice)}</strong>
                  </p>
                </div>

                <form className="space-y-5" onSubmit={handleCreatePayment}>
                  <fieldset disabled={createPayment.isPending}>
                    <legend className="mb-3 font-medium">Option de paiement</legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {([
                        { value: 'DEPOSIT', name: 'Acompte' },
                        { value: 'FULL', name: 'Paiement intégral' },
                      ] as const).map((option) => (
                        <label
                          key={option.value}
                          className="block h-full cursor-pointer"
                        >
                          <Card
                            padding="md"
                            className="h-full transition-colors"
                            style={{
                              borderColor:
                                paymentOption === option.value
                                  ? 'var(--color-chart-1)'
                                  : undefined,
                            }}
                          >
                            <span className="flex items-start gap-3">
                              <input
                                type="radio"
                                name="payment-option"
                                value={option.value}
                                checked={paymentOption === option.value}
                                onChange={() =>
                                  handlePaymentOptionChange(option.value)
                                }
                                className="mt-1 accent-[var(--color-chart-1)]"
                              />
                              <span className="min-w-0">
                                <span className="block font-semibold">
                                  {option.name}
                                </span>
                                <span
                                  className="mt-1 block text-sm"
                                  style={{ color: 'var(--color-text-muted)' }}
                                >
                                  Montant confirmé par le serveur à l’étape
                                  suivante
                                </span>
                              </span>
                            </span>
                          </Card>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <ApiErrorAlert
                    error={createPayment.error}
                    onRetry={submitPayment}
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={createPayment.isPending}
                      aria-busy={createPayment.isPending}
                    >
                      {createPayment.isPending
                        ? 'Préparation du paiement…'
                        : 'Continuer vers le paiement'}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {step === 3 && payment && (
              <Card padding="lg">
                <div className="mb-6">
                  <p
                    className="text-sm font-medium"
                    style={{ color: 'var(--color-chart-1)' }}
                  >
                    ÉTAPE 3
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold">
                    Vérifiez les montants
                  </h2>
                </div>
                <dl className="space-y-3">
                  {[
                    {
                      label: 'Montant de l’option choisie',
                      amount: payment.selectedOptionAmount,
                    },
                    { label: 'Total TTC', amount: payment.totalTtc },
                    { label: 'Reste à payer', amount: payment.remaining },
                  ].map((line) => (
                    <div
                      key={line.label}
                      className="flex items-start justify-between gap-4"
                    >
                      <dt style={{ color: 'var(--color-text-muted)' }}>
                        {line.label}
                      </dt>
                      <dd className="text-right font-semibold">
                        {formatPrice(line.amount, payment.currency)}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-8">
                  <h3 className="text-lg font-semibold">Paiement par carte</h3>
                </div>
                {gatewayError && (
                  <div
                    className="mt-4 border-l-4 p-4"
                    style={{ borderLeftColor: 'var(--color-chart-3)' }}
                    role="alert"
                  >
                    <Badge tone="danger">Paiement non confirmé</Badge>
                    <p className="mt-2">{gatewayError}</p>
                  </div>
                )}

                <form
                  className="mt-5 space-y-4"
                  onSubmit={handleConfirmPayment}
                >
                  <Field
                    id="test-card-number"
                    label="Numéro de carte de test"
                    help="Carte de test, aucune donnée réelle enregistrée."
                    error={cardError}
                  >
                    <input
                      id="test-card-number"
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-number"
                      placeholder="0000 0000 0000 0000"
                      required
                      maxLength={23}
                      value={cardNumber}
                      className="min-h-12 w-full rounded-md border border-current/20 bg-[var(--color-surface)] px-4 font-mono tracking-wider text-[var(--color-text)] focus:border-[var(--color-chart-1)]"
                      aria-invalid={cardError ? true : undefined}
                      aria-describedby={
                        cardError
                          ? 'test-card-number-hint test-card-number-error'
                          : 'test-card-number-hint'
                      }
                      onChange={(event) => {
                        setCardNumber(formatCardNumber(event.target.value))
                        setCardError('')
                      }}
                    />
                  </Field>
                  <ApiErrorAlert
                    error={confirmPayment.error}
                    onRetry={submitConfirmation}
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={confirmPayment.isPending}
                      aria-busy={confirmPayment.isPending}
                    >
                      {confirmPayment.isPending
                        ? 'Vérification…'
                        : 'Confirmer le paiement'}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {step === 4 && reservation && payment && (
              <motion.div
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
              >
                <Card padding="lg" className="text-center">
                  <div
                    className="mx-auto mb-5 flex size-20 items-center justify-center rounded-full"
                    style={{
                      background:
                        'color-mix(in srgb, var(--color-chart-1) 14%, var(--color-surface))',
                      color: 'var(--color-chart-1)',
                    }}
                  >
                    <CircleCheck size={42} aria-hidden="true" />
                  </div>
                  <Badge tone="success">Paiement confirmé</Badge>
                  <h2 className="mt-3 text-2xl font-semibold">
                    Votre séjour est confirmé
                  </h2>
                  <p className="mt-2" style={{ color: 'var(--color-text-muted)' }}>
                    Référence de réservation
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    {reservation.reference ?? reservation.id}
                  </p>

                  <dl
                    className="mt-7 space-y-3 border-t pt-5 text-left"
                    style={{
                      borderColor:
                        'color-mix(in srgb, var(--color-text) 18%, transparent)',
                    }}
                  >
                    {invoice?.subtotal !== undefined &&
                    invoice.vatAmount !== undefined &&
                    invoice.touristTaxAmount !== undefined &&
                    invoice.total !== undefined ? (
                      <>
                        <div className="flex justify-between gap-4">
                          <dt style={{ color: 'var(--color-text-muted)' }}>
                            Séjour hors taxes
                          </dt>
                          <dd className="text-right font-medium">
                            {formatPrice(invoice.subtotal, payment.currency)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt style={{ color: 'var(--color-text-muted)' }}>
                            Taxes et frais
                          </dt>
                          <dd className="text-right font-medium">
                            TVA : {formatPrice(invoice.vatAmount, payment.currency)}
                            {' · '}
                            Taxe de séjour :{' '}
                            {formatPrice(
                              invoice.touristTaxAmount,
                              payment.currency,
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt style={{ color: 'var(--color-text-muted)' }}>
                            Total TTC
                          </dt>
                          <dd className="text-right font-semibold">
                            {formatPrice(invoice.total, payment.currency)}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between gap-4">
                        <dt style={{ color: 'var(--color-text-muted)' }}>
                          Total TTC
                        </dt>
                        <dd className="text-right font-semibold">
                          {formatPrice(
                            invoice?.total ?? payment.totalTtc,
                            payment.currency,
                          )}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt style={{ color: 'var(--color-text-muted)' }}>
                        Montant payé
                      </dt>
                      <dd className="text-right font-medium">
                        {formatPrice(payment.alreadyPaid, payment.currency)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt style={{ color: 'var(--color-text-muted)' }}>
                        Solde restant
                      </dt>
                      <dd className="text-right font-medium">
                        {formatPrice(payment.remaining, payment.currency)}
                      </dd>
                    </div>
                  </dl>

                  {invoices.isPending && (
                    <div
                      className="mt-6 space-y-3 text-left"
                      role="status"
                      aria-label="Chargement de la facture"
                      aria-busy="true"
                    >
                      <Skeleton variant="text" className="w-3/4" />
                      <Skeleton variant="rect" className="h-10 w-full" />
                    </div>
                  )}
                  {invoices.isError && (
                    <div className="mt-6 text-left">
                      <ApiErrorAlert error={invoices.error} />
                      <Button
                        type="button"
                        variant="secondary"
                        className="mt-3"
                        onClick={() => void invoices.refetch()}
                      >
                        Réessayer
                      </Button>
                    </div>
                  )}
                  {invoices.isSuccess && !invoice && (
                    <p className="mt-6 text-left" role="status">
                      La facture n’est pas encore disponible. Vous pourrez la
                      télécharger depuis vos factures dès qu’elle sera émise.
                    </p>
                  )}
                  {invoice && (
                    <div className="mt-6 text-left">
                      <p>
                        Facture {invoice.number ?? `n° ${invoice.id}`} —{' '}
                        {formatPrice(invoice.total, payment.currency)}
                      </p>
                      <ApiErrorAlert
                        error={invoicePdf.error}
                        onRetry={handleDownloadInvoice}
                      />
                      <Button
                        type="button"
                        className="mt-3"
                        onClick={handleDownloadInvoice}
                        disabled={invoicePdf.isPending}
                      >
                        <Download size={17} aria-hidden="true" />
                        {invoicePdf.isPending
                          ? 'Préparation du PDF…'
                          : 'Télécharger la facture PDF'}
                      </Button>
                    </div>
                  )}

                  <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => navigate('/client/mes-reservations')}
                    >
                      <CalendarDays size={17} aria-hidden="true" />
                      Voir mes réservations
                    </Button>
                    <Button
                      type="button"
                      onClick={() => navigate('/client')}
                    >
                      <Search size={17} aria-hidden="true" />
                      Retour à la recherche
                    </Button>
                  </div>
                </Card>
              </motion.div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
