import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CreditCard,
  Download,
  Moon,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiRequestError } from '@/api'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  Toast,
} from '@/components/ui'
import {
  useCancelMyReservation,
  useConfirmMyPayment,
  useCreateMyPayment,
  useMyInvoices,
  useMyInvoicePdf,
  useMyPayments,
  useMyReservations,
  type ClientInvoice,
  type ClientPayment,
  type ClientReservation,
  type PaymentOption,
} from '@/hooks/useClientBooking'

function formatPrice(value: number | undefined, currency?: string | null) {
  if (value === undefined) return 'Non communiqué'
  return formatCurrency(value, currency)
}

function formatDate(value: string | undefined) {
  if (!value) return 'Non communiquée'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function parseDate(value: string | undefined) {
  if (!value) return null
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? null : date
}

function isAfterToday(value: string | undefined) {
  const date = parseDate(value)
  if (!date) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return date > today
}

function getNightCount(checkIn: string | undefined, checkOut: string | undefined) {
  const start = parseDate(checkIn)
  const end = parseDate(checkOut)
  if (!start || !end || end < start) return null
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

function getPaymentStatus(
  total: number | undefined,
  paid: number,
  remaining: number,
) {
  if (total === undefined) {
    return { label: 'Paiement non communiqué', tone: 'neutral' as const }
  }
  if (remaining === 0) return { label: 'Payée', tone: 'success' as const }
  if (paid > 0) return { label: 'Partiellement payée', tone: 'warning' as const }
  return { label: 'À régler', tone: 'neutral' as const }
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    const apiMessage = error.message.trim()
    if (apiMessage) return apiMessage

    switch (error.status) {
      case 404:
        return 'La ressource demandée est introuvable.'
      case 409:
        return 'Cette action est impossible dans l’état actuel de la réservation.'
      case 400:
        return 'Les informations saisies sont invalides.'
      default:
        return error.status > 0
          ? `Le serveur a refusé la demande (${error.status}).`
          : 'La communication avec le serveur a échoué.'
    }
  }
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function reservationStatus(reservation: ClientReservation) {
  switch (reservation.status) {
    case 'CONFIRMED':
      return { label: 'Confirmée', tone: 'success' as const }
    case 'CHECKED_IN':
      return { label: 'Occupée', tone: 'info' as const }
    case 'CHECKED_OUT':
      return { label: 'Terminée', tone: 'neutral' as const }
    case 'CANCELED':
      return { label: 'Annulée', tone: 'danger' as const }
    case 'NO_SHOW':
      return { label: 'Absent', tone: 'warning' as const }
    default:
      return { label: 'Statut non communiqué', tone: 'neutral' as const }
  }
}

function getInvoiceFilename(invoice: ClientInvoice) {
  const number = invoice.number?.replace(/[^a-zA-Z0-9_-]/g, '') || 'facture'
  return `${number}.pdf`
}

export default function ReservationsPage() {
  const reservations = useMyReservations()
  const payments = useMyPayments()
  const invoices = useMyInvoices(true)
  const cancelReservation = useCancelMyReservation()
  const createPayment = useCreateMyPayment()
  const confirmPayment = useConfirmMyPayment()
  const invoicePdf = useMyInvoicePdf()
  const idempotencyKey = useRef<string | null>(null)

  const [cancelTarget, setCancelTarget] = useState<ClientReservation | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [paymentTarget, setPaymentTarget] = useState<ClientReservation | null>(null)
  const [payment, setPayment] = useState<ClientPayment | null>(null)
  const [cardNumber, setCardNumber] = useState('')
  const [cardError, setCardError] = useState('')
  const [gatewayError, setGatewayError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'danger' } | null>(null)

  function getPaidAndRemaining(
    reservation: ClientReservation,
    invoice?: ClientInvoice,
  ) {
    const reservationPayments = (payments.data ?? []).filter(
      (item) =>
        item.reservationId === reservation.id,
    )
    const payment = reservationPayments[0]
    const confirmedPayments = reservationPayments.filter(
      (item) => item.status === 'SUCCEEDED' || item.status === 'PARTIALLY_REFUNDED',
    )
    const paid = payment?.alreadyPaid ?? confirmedPayments.reduce(
      (sum, item) => sum + (item.amount ?? 0),
      0,
    )
    const total =
      payment?.totalTtc ?? invoice?.total ?? reservation.totalPrice
    return {
      paid,
      total,
      totalTtc: payment?.totalTtc !== undefined || invoice?.total !== undefined,
      currency: payment?.currency,
      remaining:
        payment?.remaining ?? Math.max((total ?? 0) - paid, 0),
    }
  }

  function closePaymentDialog() {
    if (createPayment.isPending || confirmPayment.isPending) return
    setPaymentTarget(null)
    setPayment(null)
    setCardNumber('')
    setCardError('')
    setGatewayError('')
  }

  function openPayment(reservation: ClientReservation) {
    idempotencyKey.current = null
    setPaymentTarget(reservation)
    setPayment(null)
    setCardNumber('')
    setCardError('')
    setGatewayError('')
  }

  function handleCreatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (paymentTarget?.id === undefined) return

    idempotencyKey.current ??= crypto.randomUUID()
    const paymentOption: PaymentOption = 'FULL'
    createPayment.mutate(
      {
        reservationId: paymentTarget.id,
        paymentOption,
        idempotencyKey: idempotencyKey.current,
      },
      {
        onSuccess: (createdPayment) => {
          setPayment(createdPayment)
          idempotencyKey.current = null
        },
      },
    )
  }

  function handleConfirmPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
          setToast({ message: 'Paiement confirmé.', tone: 'success' })
          setPaymentTarget(null)
          setPayment(null)
        },
      },
    )
  }

  function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (cancelTarget?.id === undefined || !cancelReason.trim()) return

    cancelReservation.mutate(
      { id: cancelTarget.id, reason: cancelReason.trim() },
      {
        onSuccess: () => {
          setCancelTarget(null)
          setCancelReason('')
          setToast({ message: 'Réservation annulée.', tone: 'success' })
        },
      },
    )
  }

  function handleDownloadInvoice(reservation: ClientReservation) {
    const invoice = (invoices.data ?? []).find(
      (item) => item.reservationId === reservation.id,
    )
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

  function renderReservationCards(items: ClientReservation[]) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {items.map((reservation) => {
          const status = reservationStatus(reservation)
          const invoice = (invoices.data ?? []).find(
            (item) => item.reservationId === reservation.id,
          )
          const { paid, remaining, total, totalTtc, currency } =
            getPaidAndRemaining(reservation, invoice)
          const paymentStatus = payments.isPending
            ? { label: 'Chargement du paiement', tone: 'neutral' as const }
            : payments.isError
              ? { label: 'Paiement indisponible', tone: 'neutral' as const }
              : getPaymentStatus(total, paid, remaining)
          const nights = getNightCount(
            reservation.checkInDate,
            reservation.checkOutDate,
          )
          const arrivalIsFuture = isAfterToday(reservation.checkInDate)
          const canCancel = reservation.status === 'CONFIRMED' && arrivalIsFuture
          const showDisabledCancel =
            !canCancel &&
            reservation.status !== 'CANCELED' &&
            reservation.status !== 'CHECKED_OUT'
          const cancelUnavailableReason = !parseDate(reservation.checkInDate)
            ? 'Date d’arrivée indisponible : contactez l’hôtel.'
            : !arrivalIsFuture
              ? 'Annulation impossible le jour de l’arrivée ou après : contactez l’hôtel'
              : 'Cette réservation ne peut pas être annulée dans son état actuel.'
          const canPay = remaining > 0 && reservation.status === 'CONFIRMED'

          return (
            <Card
              as="article"
              padding="lg"
              className="reservation-card"
              key={reservation.id ?? reservation.reference}
            >
              <div className="reservation-card__body">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="mb-1 text-sm">{reservation.reference ? `Réservation ${reservation.reference}` : 'Réservation'}</p>
                    <h2 className="m-0 text-xl font-semibold">
                      {reservation.roomTypeName ??
                        reservation.roomTypeCode ??
                        'Chambre'}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <Badge tone={paymentStatus.tone}>{paymentStatus.label}</Badge>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-sm">Dates du séjour</p>
                    <p className="m-0 font-medium">
                      {formatDate(reservation.checkInDate)} – {formatDate(reservation.checkOutDate)}
                    </p>
                    {nights !== null && (
                      <p className="mt-1 flex items-center gap-1 text-sm">
                        <Moon size={15} aria-hidden="true" />
                        {nights} {nights === 1 ? 'nuit' : 'nuits'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 text-sm">Type de chambre</p>
                    <p className="m-0 font-medium">
                      {reservation.roomTypeName ??
                        reservation.roomTypeCode ??
                        'Non communiqué'}
                    </p>
                  </div>
                </div>

                <dl className="mt-6">
                  {invoice?.subtotal !== undefined &&
                  invoice.vatAmount !== undefined &&
                  invoice.touristTaxAmount !== undefined &&
                  invoice.total !== undefined ? (
                    <>
                      <dt className="mb-1 text-sm">Séjour hors taxes</dt>
                      <dd className="m-0 font-medium">
                        {formatPrice(invoice.subtotal, currency)}
                      </dd>
                      <dt className="mb-1 mt-3 text-sm">Taxes et frais</dt>
                      <dd className="m-0 font-medium">
                        TVA : {formatPrice(invoice.vatAmount, currency)}
                        {' · '}
                        Taxe de séjour :{' '}
                        {formatPrice(invoice.touristTaxAmount, currency)}
                      </dd>
                      <dt className="mb-1 mt-3 text-sm">Total TTC</dt>
                      <dd className="m-0 text-2xl font-semibold">
                        {formatPrice(invoice.total, currency)}
                      </dd>
                    </>
                  ) : (
                    <>
                      <dt className="mb-1 text-sm">
                        {totalTtc ? 'Total TTC' : 'Séjour hors taxes'}
                      </dt>
                      <dd className="m-0 text-2xl font-semibold">
                        {formatPrice(total, currency)}
                      </dd>
                    </>
                  )}
                </dl>

                {totalTtc && (
                  <dl className="mt-5 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-sm">Montant payé</dt>
                      <dd className="m-0 font-medium">{formatPrice(paid, currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-sm">Solde restant</dt>
                      <dd className="m-0 font-medium">{formatPrice(remaining, currency)}</dd>
                    </div>
                  </dl>
                )}

                {payments.isError && (
                  <p role="alert" className="ui-field__error mt-4">
                    {getErrorMessage(payments.error)}
                  </p>
                )}
                {invoices.isError && (
                  <p role="alert" className="ui-field__error mt-4">
                    {getErrorMessage(invoices.error)}
                  </p>
                )}

                <div className="reservation-card__actions flex flex-wrap gap-3">
                  {canPay && (
                    <Button type="button" onClick={() => openPayment(reservation)}>
                      <CreditCard size={17} />
                      Payer le solde
                    </Button>
                  )}
                  {invoice?.id !== undefined && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleDownloadInvoice(reservation)}
                      disabled={invoicePdf.isPending}
                    >
                      <Download size={17} />
                      {invoicePdf.isPending ? 'Préparation du PDF…' : 'Télécharger la facture PDF'}
                    </Button>
                  )}
                  {canCancel ? (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => {
                        setCancelTarget(reservation)
                        setCancelReason('')
                      }}
                    >
                      <XCircle size={17} />
                      Annuler
                    </Button>
                  ) : showDisabledCancel ? (
                    <>
                      <Button type="button" variant="danger" disabled>
                        <XCircle size={17} />
                        Annuler
                      </Button>
                      <p className="basis-full text-sm" role="note">
                        {cancelUnavailableReason}
                      </p>
                    </>
                  ) : null}
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="ESPACE CLIENT"
        title="Mes réservations"
        description="Consultez vos séjours, paiements, factures et annulations."
      />

      {reservations.isPending && (
        <section
          className="grid grid-cols-1 gap-5 lg:grid-cols-2"
          aria-label="Chargement des réservations"
          aria-busy="true"
        >
          <p className="sr-only" role="status">Chargement de vos réservations…</p>
          {[0, 1].map((item) => (
            <Card padding="lg" key={item}>
              <div className="grid gap-5">
                <Skeleton width="55%" height={24} />
                <Skeleton width="85%" />
                <Skeleton width="40%" height={32} />
                <Skeleton width="100%" height={42} variant="rect" />
              </div>
            </Card>
          ))}
        </section>
      )}

      {reservations.isError && (
        <Card padding="lg" className="mx-auto max-w-2xl">
          <div className="flex items-start gap-4">
            <AlertCircle size={24} aria-hidden="true" />
            <div className="grid gap-4">
              <div>
                <h2 className="mb-2 mt-0">Vos réservations sont indisponibles</h2>
                <p className="m-0" role="alert">{getErrorMessage(reservations.error)}</p>
              </div>
              <Button type="button" variant="secondary" onClick={() => void reservations.refetch()}>
                Réessayer
              </Button>
            </div>
          </div>
        </Card>
      )}

      {reservations.isSuccess && reservations.data.length === 0 && (
        <Card padding="lg" className="mx-auto max-w-2xl">
          <div className="flex justify-center">
            <EmptyState
              title="Aucune réservation"
              description="Recherchez une chambre pour trouver le séjour qui vous convient."
              icon={<CalendarDays size={30} />}
              action={
                <Link
                  to="/client"
                  className="ui-button ui-button--primary ui-button--md"
                >
                  Rechercher une chambre
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              }
            />
          </div>
        </Card>
      )}

      {reservations.isSuccess && reservations.data.length > 0 && (
        <ReservationSections
          reservations={reservations.data}
          today={new Date()}
          renderCards={renderReservationCards}
        />
      )}

      <Dialog
        open={cancelTarget !== null}
        onClose={() => {
          if (!cancelReservation.isPending) {
            setCancelTarget(null)
            setCancelReason('')
          }
        }}
        title="Annuler la réservation"
        description="Cette action annule la réservation dans son état actuel."
      >
        <form onSubmit={handleCancel}>
          {cancelReservation.error && (
            <p role="alert">{getErrorMessage(cancelReservation.error)}</p>
          )}
          <Input
            id="cancel-reason"
            label="Motif d’annulation"
            required
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
          <Button type="submit" variant="danger" disabled={cancelReservation.isPending || !cancelReason.trim()}>
            {cancelReservation.isPending ? 'Annulation…' : 'Confirmer l’annulation'}
          </Button>
        </form>
      </Dialog>

      <Dialog
        open={paymentTarget !== null}
        onClose={closePaymentDialog}
        title="Payer le solde restant"
        description={
          paymentTarget
            ? `Référence ${paymentTarget.reference ?? paymentTarget.id ?? ''}`
            : undefined
        }
      >
        {paymentTarget && !payment && (
          <form onSubmit={handleCreatePayment}>
            {createPayment.error && (
              <p role="alert">{getErrorMessage(createPayment.error)}</p>
            )}
            {(() => {
              const invoice = (invoices.data ?? []).find(
                (item) => item.reservationId === paymentTarget.id,
              )
              const amounts = getPaidAndRemaining(paymentTarget, invoice)
              return (
                <>
                  <dl>
                    <dt>{amounts.totalTtc ? 'Solde à payer' : 'Séjour hors taxes'}</dt>
                    <dd>
                      {formatPrice(
                        amounts.totalTtc
                          ? amounts.remaining
                          : paymentTarget.totalPrice,
                        amounts.currency,
                      )}
                    </dd>
                  </dl>
                  {!amounts.totalTtc && (
                    <p>
                      Le total TTC et le solde exact seront calculés par le serveur.
                    </p>
                  )}
                </>
              )
            })()}
            <Button type="submit" disabled={createPayment.isPending}>
              {createPayment.isPending ? 'Préparation du paiement…' : 'Continuer vers le paiement'}
            </Button>
          </form>
        )}

        {payment && (
          <form onSubmit={handleConfirmPayment}>
            <dl>
              <dt>Montant du paiement</dt>
              <dd>{formatPrice(payment.selectedOptionAmount, payment.currency)}</dd>
              <dt>Total TTC</dt>
              <dd>{formatPrice(payment.totalTtc, payment.currency)}</dd>
              <dt>Reste à payer</dt>
              <dd>{formatPrice(payment.remaining, payment.currency)}</dd>
            </dl>
            {gatewayError && <p role="alert">{gatewayError}</p>}
            {confirmPayment.error && (
              <p role="alert">{getErrorMessage(confirmPayment.error)}</p>
            )}
            <Input
              id="payment-test-card"
              label="Numéro de carte de test"
              type="text"
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="12 à 19 chiffres"
              required
              maxLength={23}
              value={cardNumber}
              onChange={(event) => {
                setCardNumber(event.target.value)
                setCardError('')
              }}
              error={cardError}
            />
            <Button type="submit" disabled={confirmPayment.isPending}>
              {confirmPayment.isPending ? 'Vérification…' : 'Confirmer le paiement'}
            </Button>
          </form>
        )}
      </Dialog>

      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}
    </>
  )
}

function ReservationSections({
  reservations,
  today,
  renderCards,
}: {
  reservations: ClientReservation[]
  today: Date
  renderCards: (items: ClientReservation[]) => ReactNode
}) {
  const todayAtMidnight = new Date(today)
  todayAtMidnight.setHours(0, 0, 0, 0)
  const groups: Record<'upcoming' | 'current' | 'past' | 'other', ClientReservation[]> = {
    upcoming: [],
    current: [],
    past: [],
    other: [],
  }

  reservations.forEach((reservation) => {
    const checkIn = parseDate(reservation.checkInDate)
    const checkOut = parseDate(reservation.checkOutDate)
    if (checkIn && checkIn > todayAtMidnight) {
      groups.upcoming.push(reservation)
    } else if (checkOut && checkOut < todayAtMidnight) {
      groups.past.push(reservation)
    } else if (checkIn && checkOut) {
      groups.current.push(reservation)
    } else {
      groups.other.push(reservation)
    }
  })

  return (
    <section className="grid gap-8" aria-label="Liste des réservations">
      {groups.other.length > 0 && renderCards(groups.other)}
      {groups.upcoming.length > 0 && (
        <section className="grid gap-4" aria-labelledby="upcoming-reservations">
          <h2 className="m-0 text-xl font-semibold" id="upcoming-reservations">À venir</h2>
          {renderCards(groups.upcoming)}
        </section>
      )}
      {groups.current.length > 0 && (
        <section className="grid gap-4" aria-labelledby="current-reservations">
          <h2 className="m-0 text-xl font-semibold" id="current-reservations">En cours</h2>
          {renderCards(groups.current)}
        </section>
      )}
      {groups.past.length > 0 && (
        <section className="grid gap-4" aria-labelledby="past-reservations">
          <h2 className="m-0 text-xl font-semibold" id="past-reservations">Passées</h2>
          {renderCards(groups.past)}
        </section>
      )}
    </section>
  )
}
