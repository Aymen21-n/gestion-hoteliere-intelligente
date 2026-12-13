import { useRef, useState, type FormEvent } from 'react'
import { Download, CreditCard, XCircle } from 'lucide-react'
import { ApiRequestError } from '@/api'
import {
  Badge,
  Button,
  Card,
  Dialog,
  Input,
  PageHeader,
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

function formatPrice(value: number | undefined, currency = 'MAD') {
  if (value === undefined) return 'Non communiqué'
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
  }).format(value)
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

function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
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

  function getPaidAndRemaining(reservation: ClientReservation) {
    const total = reservation.totalPrice ?? 0
    const confirmedPayments = (payments.data ?? []).filter(
      (item) =>
        item.reservationId === reservation.id &&
        (item.status === 'SUCCEEDED' || item.status === 'PARTIALLY_REFUNDED'),
    )
    const paid = confirmedPayments.reduce(
      (sum, item) => sum + (item.amount ?? 0),
      0,
    )
    return {
      paid,
      remaining: Math.max(total - paid, 0),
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

  return (
    <>
      <PageHeader
        eyebrow="ESPACE CLIENT"
        title="Mes réservations"
        description="Consultez vos séjours, paiements, factures et annulations."
      />

      {reservations.isPending && (
        <Card padding="lg">
          <p role="status">Chargement de vos réservations…</p>
        </Card>
      )}

      {reservations.isError && (
        <Card padding="lg">
          <p role="alert">{getErrorMessage(reservations.error)}</p>
          <Button type="button" variant="secondary" onClick={() => void reservations.refetch()}>
            Réessayer
          </Button>
        </Card>
      )}

      {reservations.isSuccess && reservations.data.length === 0 && (
        <Card padding="lg">
          <h2>Aucune réservation</h2>
          <p>Votre espace ne contient encore aucun séjour.</p>
        </Card>
      )}

      {reservations.isSuccess && reservations.data.length > 0 && (
        <section aria-label="Liste des réservations">
          {reservations.data.map((reservation) => {
            const status = reservationStatus(reservation)
            const { paid, remaining } = getPaidAndRemaining(reservation)
            const invoice = (invoices.data ?? []).find(
              (item) => item.reservationId === reservation.id,
            )
            const canCancel =
              reservation.status === 'CONFIRMED'
            const canPay =
              remaining > 0 &&
              reservation.status === 'CONFIRMED'

            return (
              <Card as="article" padding="lg" key={reservation.id ?? reservation.reference}>
                <header>
                  <h2>{reservation.roomTypeName ?? 'Chambre'}</h2>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </header>
                <dl>
                  <dt>Référence</dt>
                  <dd>{reservation.reference ?? reservation.id ?? 'Non communiquée'}</dd>
                  <dt>Dates</dt>
                  <dd>
                    Du {formatDate(reservation.checkInDate)} au {formatDate(reservation.checkOutDate)}
                  </dd>
                  <dt>Type de chambre</dt>
                  <dd>
                    {reservation.roomTypeName ??
                      reservation.roomTypeCode ??
                      'Non communiqué'}
                  </dd>
                  <dt>Montant payé</dt>
                  <dd>{formatPrice(paid)}</dd>
                  <dt>Solde restant</dt>
                  <dd>{formatPrice(remaining)}</dd>
                </dl>

                {payments.isError && (
                  <p role="alert">{getErrorMessage(payments.error)}</p>
                )}
                {invoices.isError && (
                  <p role="alert">{getErrorMessage(invoices.error)}</p>
                )}

                <div>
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
                  {canCancel && (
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
                  )}
                </div>
              </Card>
            )
          })}
        </section>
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
            <dl>
              <dt>Solde à payer</dt>
              <dd>{formatPrice(getPaidAndRemaining(paymentTarget).remaining)}</dd>
            </dl>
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
