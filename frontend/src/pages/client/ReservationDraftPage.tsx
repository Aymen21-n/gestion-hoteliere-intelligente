import { useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CircleCheck, Download, Search } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiRequestError } from '@/api'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  ProgressBar,
  Select,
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

function formatPrice(value: number | undefined, currency?: string | null) {
  if (value === undefined) return 'Non communiqué'
  return formatCurrency(value, currency)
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

function ApiErrorAlert({ error }: { error: unknown }) {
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
    <div role="alert" aria-live="assertive">
      <strong>{getErrorTitle(error)}</strong>
      <p>{message}</p>
      {fieldErrors && fieldErrors.length > 0 && (
        <ul>
          {fieldErrors.map((fieldError, index) => (
            <li key={`${fieldError.field ?? 'champ'}-${index}`}>
              {fieldError.field && <strong>{fieldError.field} : </strong>}
              {fieldError.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function getInvoiceFilename(invoice: ClientInvoice) {
  const number = invoice.number?.replace(/[^a-zA-Z0-9_-]/g, '') || 'facture'
  return `${number}.pdf`
}

export default function ReservationDraftPage() {
  const [searchParams] = useSearchParams()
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
  const [cardNumber, setCardNumber] = useState('')
  const [cardError, setCardError] = useState('')
  const [gatewayError, setGatewayError] = useState('')

  const roomTypeIdValue = searchParams.get('roomTypeId')
  const roomTypeId = roomTypeIdValue ? Number(roomTypeIdValue) : Number.NaN
  const checkIn = searchParams.get('checkIn')
  const checkOut = searchParams.get('checkOut')
  const guestCountValue = searchParams.get('guests')
  const guestCount = guestCountValue ? Number(guestCountValue) : Number.NaN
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
  const invoices = useMyInvoices(step === 4 && reservation?.id !== undefined)
  const invoice = invoices.data?.find(
    (item) => item.reservationId === reservation?.id,
  )

  function handleCreateReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hasReservationDetails || !checkIn || !checkOut) return

    createReservation.mutate(
      {
        roomTypeId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        adults: guestCount,
        children: 0,
      },
      {
        onSuccess: (createdReservation) => {
          setReservation(createdReservation)
          setStep(2)
        },
      },
    )
  }

  function handleCreatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
          setStep(4)
        },
      },
    )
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

  function handlePaymentOptionSelect(value: string) {
    if (value === 'DEPOSIT' || value === 'FULL') {
      handlePaymentOptionChange(value)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="ESPACE CLIENT"
        title={step === 4 ? 'Votre séjour est confirmé' : 'Votre réservation'}
        description="Suivez les étapes pour confirmer votre séjour en toute simplicité."
      />
      {hasReservationDetails && (
        <Card padding="md">
          <ProgressBar
            label={`Étape ${Math.min(step, 3)} sur 3`}
            max={3}
            value={Math.min(step, 3)}
          />
          <ol aria-label="Étapes de réservation">
            <li aria-current={step === 1 ? 'step' : undefined}>Séjour</li>
            <li aria-current={step === 2 ? 'step' : undefined}>Paiement</li>
            <li aria-current={step >= 3 ? 'step' : undefined}>Confirmation</li>
          </ol>
        </Card>
      )}

      {!hasReservationDetails ? (
        <Card padding="lg">
          <h2>Votre recherche n’est plus disponible</h2>
          <p>
            Les informations de la recherche sont incomplètes ou invalides.
            Relancez une recherche pour choisir une chambre et préparer votre séjour.
          </p>
          <Button type="button" onClick={() => navigate('/client')}>
            <Search size={17} /> Rechercher une chambre
          </Button>
        </Card>
      ) : (
        <>
          {step === 1 && (
            <Card padding="lg">
              <h2>Récapitulatif de votre séjour</h2>
              <dl>
                <dt>Type de chambre</dt>
                <dd>{roomName}</dd>
                <dt>Arrivée</dt>
                <dd>{checkIn}</dd>
                <dt>Départ</dt>
                <dd>{checkOut}</dd>
                <dt>Personnes</dt>
                <dd>
                  {guestCount} adulte{guestCount > 1 ? 's' : ''}, 0 enfant
                </dd>
                <dt>Estimation issue des disponibilités</dt>
                <dd>{formatPrice(estimatedTotal)}</dd>
              </dl>
              <p>
                Le prix définitif sera calculé par le serveur lors de la
                confirmation de la réservation.
              </p>
              <ApiErrorAlert error={createReservation.error} />
              <form onSubmit={handleCreateReservation}>
                <Button
                  type="submit"
                  disabled={createReservation.isPending}
                  aria-busy={createReservation.isPending}
                >
                  {createReservation.isPending
                    ? 'Confirmation…'
                    : 'Confirmer'}
                </Button>
              </form>
            </Card>
          )}

          {step === 2 && reservation && (
            <Card padding="lg">
              <Badge tone="success">Réservation créée</Badge>
              <h2>Choisissez votre paiement</h2>
              <p>
                Référence : <strong>{reservation.reference ?? reservation.id}</strong>
              </p>
              <p>
                Séjour hors taxes calculé par le serveur :{' '}
                <strong>{formatPrice(reservation.totalPrice)}</strong>
              </p>
              <ApiErrorAlert error={createPayment.error} />
              <form onSubmit={handleCreatePayment}>
                <Select
                  id="payment-option"
                  label="Option de paiement"
                  value={paymentOption}
                  onChange={(event) =>
                    handlePaymentOptionSelect(event.target.value)
                  }
                  disabled={createPayment.isPending}
                >
                  <option value="DEPOSIT">Acompte</option>
                  <option value="FULL">Paiement intégral</option>
                </Select>
                <p>
                  Les montants exacts seront affichés par le serveur avant le
                  paiement.
                </p>
                <Button type="submit" disabled={createPayment.isPending}>
                  {createPayment.isPending
                    ? 'Préparation du paiement…'
                    : 'Continuer vers le paiement'}
                </Button>
              </form>
            </Card>
          )}

          {step === 3 && payment && (
            <Card padding="lg">
              <h2>Vérifiez les montants</h2>
              <dl>
                <dt>Montant de l’option choisie</dt>
                <dd>
                  {formatPrice(payment.selectedOptionAmount, payment.currency)}
                </dd>
                <dt>Total TTC</dt>
                <dd>{formatPrice(payment.totalTtc, payment.currency)}</dd>
                <dt>Reste à payer</dt>
                <dd>{formatPrice(payment.remaining, payment.currency)}</dd>
              </dl>
              <h3>Paiement par carte simulé</h3>
              <p>
                Utilisez un numéro de carte de test. Aucune carte réelle ni
                donnée de carte ne sera enregistrée.
              </p>
              {gatewayError && <p role="alert">{gatewayError}</p>}
              <ApiErrorAlert error={confirmPayment.error} />
              <form onSubmit={handleConfirmPayment}>
                <Input
                  id="test-card-number"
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
                <Button
                  type="submit"
                  disabled={confirmPayment.isPending}
                  aria-busy={confirmPayment.isPending}
                >
                  {confirmPayment.isPending
                    ? 'Vérification…'
                    : 'Confirmer le paiement'}
                </Button>
              </form>
            </Card>
          )}

          {step === 4 && reservation && payment && (
            <motion.div
              initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
            >
              <Card padding="lg">
                <CircleCheck size={40} aria-hidden="true" />
                <h2>Paiement confirmé</h2>
                <p>
                  Votre réservation{' '}
                  <strong>{reservation.reference ?? reservation.id}</strong> est
                  confirmée.
                </p>
                <dl>
                  {invoice?.subtotal !== undefined &&
                  invoice.vatAmount !== undefined &&
                  invoice.touristTaxAmount !== undefined &&
                  invoice.total !== undefined ? (
                    <>
                      <dt>Séjour hors taxes</dt>
                      <dd>{formatPrice(invoice.subtotal, payment?.currency)}</dd>
                      <dt>Taxes et frais</dt>
                      <dd>
                        TVA : {formatPrice(invoice.vatAmount, payment?.currency)}
                        {' · '}
                        Taxe de séjour :{' '}
                        {formatPrice(invoice.touristTaxAmount, payment?.currency)}
                      </dd>
                      <dt>Total TTC</dt>
                      <dd>{formatPrice(invoice.total, payment?.currency)}</dd>
                    </>
                  ) : (
                    <>
                      <dt>Total TTC</dt>
                      <dd>
                        {formatPrice(
                          invoice?.total ?? payment.totalTtc,
                          payment.currency,
                        )}
                      </dd>
                    </>
                  )}
                  <dt>Montant payé</dt>
                  <dd>{formatPrice(payment.alreadyPaid, payment.currency)}</dd>
                  <dt>Solde restant</dt>
                  <dd>{formatPrice(payment.remaining, payment.currency)}</dd>
                </dl>
                {invoices.isPending && (
                  <p role="status">Recherche de votre facture…</p>
                )}
                {invoices.isError && (
                  <>
                    <ApiErrorAlert error={invoices.error} />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void invoices.refetch()}
                    >
                      Réessayer
                    </Button>
                  </>
                )}
                {invoices.isSuccess && !invoice && (
                  <p role="status">
                    La facture n’est pas encore disponible. Vous pourrez la
                    télécharger depuis vos factures dès qu’elle sera émise.
                  </p>
                )}
                {invoice && (
                  <>
                    <p>
                      Facture {invoice.number ?? `n° ${invoice.id}`} —{' '}
                      {formatPrice(invoice.total, payment?.currency)}
                    </p>
                    <ApiErrorAlert error={invoicePdf.error} />
                    <Button
                      type="button"
                      onClick={handleDownloadInvoice}
                      disabled={invoicePdf.isPending}
                    >
                      <Download size={17} />
                      {invoicePdf.isPending
                        ? 'Préparation du PDF…'
                        : 'Télécharger la facture PDF'}
                    </Button>
                  </>
                )}
                <p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => navigate('/client')}
                  >
                    <Search size={17} /> Nouvelle recherche
                  </Button>
                </p>
              </Card>
            </motion.div>
          )}
        </>
      )}
    </>
  )
}
