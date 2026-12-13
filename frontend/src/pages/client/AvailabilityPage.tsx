import { useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, Input, PageHeader } from '@/components/ui'
import { usePublicAvailability } from '@/hooks/usePublicAvailability'

type AvailabilitySearch = {
  checkIn: string
  checkOut: string
  guests: number
}

function formatDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function nextDate(value: string) {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  date.setDate(date.getDate() + 1)
  return formatDate(date)
}

function formatPrice(value: number | undefined) {
  if (value === undefined) return 'Non communiqué'
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(value)
}

export default function AvailabilityPage() {
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const [checkIn, setCheckIn] = useState(() => formatDate(new Date()))
  const [checkOut, setCheckOut] = useState(() => nextDate(formatDate(new Date())))
  const [guests, setGuests] = useState('2')
  const [search, setSearch] = useState<AvailabilitySearch | null>(null)
  const availability = usePublicAvailability(search)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const guestCount = Number(guests)
    if (!Number.isInteger(guestCount) || guestCount < 1) return

    setSearch({ checkIn, checkOut, guests: guestCount })
  }

  function handleReserve(
    roomTypeId: number | undefined,
    roomName: string | undefined,
    estimatedTotal: number | undefined,
  ) {
    if (roomTypeId === undefined || !search) return

    const params = new URLSearchParams({
      roomTypeId: String(roomTypeId),
      checkIn: search.checkIn,
      checkOut: search.checkOut,
      guests: String(search.guests),
      roomName: roomName ?? '',
      estimatedTotal: estimatedTotal === undefined ? '' : String(estimatedTotal),
    })
    navigate(`/client/reserver?${params.toString()}`)
  }

  return (
    <>
      <section className="login-visual" aria-labelledby="availability-hero-title">
        <div className="login-visual__art" aria-hidden="true">
          <div className="login-visual__arch login-visual__arch--back" />
          <div className="login-visual__arch login-visual__arch--front" />
          <div className="login-visual__horizon" />
          <div className="login-visual__plant login-visual__plant--one" />
          <div className="login-visual__plant login-visual__plant--two" />
          <span className="login-visual__sun" />
        </div>
        <div className="login-visual__copy">
          <p className="login-eyebrow"><span /> VOTRE PROCHAIN SÉJOUR</p>
          <h2 id="availability-hero-title">L’art de se sentir <em>chez soi.</em></h2>
          <p>Choisissez vos dates et laissez-nous trouver la chambre qui vous ressemble.</p>
          <Card padding="md">
            <form className="login-form" onSubmit={handleSubmit}>
              <Input
                id="availability-check-in"
                label="Arrivée"
                type="date"
                required
                min={formatDate(new Date())}
                value={checkIn}
                onChange={(event) => {
                  const value = event.target.value
                  setCheckIn(value)
                  if (checkOut <= value) setCheckOut(nextDate(value))
                }}
              />
              <Input
                id="availability-check-out"
                label="Départ"
                type="date"
                required
                min={nextDate(checkIn)}
                value={checkOut}
                onChange={(event) => setCheckOut(event.target.value)}
              />
              <Input
                id="availability-guests"
                label="Nombre de personnes"
                type="number"
                min={1}
                step={1}
                required
                value={guests}
                onChange={(event) => setGuests(event.target.value)}
              />
              <Button type="submit" size="lg" fullWidth disabled={availability.isFetching}>
                {availability.isFetching ? 'Recherche…' : <>Rechercher <Search size={17} /></>}
              </Button>
            </form>
          </Card>
        </div>
      </section>

      <section aria-label="Résultats de la recherche">
        <PageHeader
          eyebrow="SÉLECTION MAISON AURELIA"
          title="Les chambres disponibles"
          description="Des espaces soigneusement pensés pour la douceur de votre séjour."
        />

        {!search && (
          <Card padding="lg">
            <p role="status">Indiquez vos dates et le nombre de personnes pour découvrir les disponibilités.</p>
          </Card>
        )}

        {search && availability.isPending && (
          <Card padding="lg" aria-busy="true">
            <p role="status">Nous recherchons les chambres disponibles pour votre séjour…</p>
          </Card>
        )}

        {search && availability.isError && (
          <Card padding="lg">
            <p role="alert">
              {availability.error instanceof Error
                ? availability.error.message
                : 'La recherche n’a pas abouti. Veuillez réessayer.'}
            </p>
          </Card>
        )}

        {search && availability.isSuccess && availability.data.length === 0 && (
          <Card padding="lg">
            <p role="status">Aucune chambre ne correspond à ces dates et à ce nombre de personnes.</p>
          </Card>
        )}

        {search && availability.isSuccess && availability.data.length > 0 && (
          <div>
            {availability.data.map((room, index) => {
              const isAvailable = typeof room.available === 'number' && room.available > 0
              const canReserve = isAvailable && room.roomTypeId !== undefined
              const statusLabel = typeof room.available !== 'number'
                ? 'Disponibilité non renseignée'
                : isAvailable
                  ? `${room.available} chambre${room.available > 1 ? 's' : ''} disponible${room.available > 1 ? 's' : ''}`
                  : 'Complet'

              return (
                <motion.div
                  key={room.roomTypeId ?? room.code ?? index}
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.35,
                    delay: prefersReducedMotion ? 0 : index * 0.08,
                  }}
                >
                  <Card as="article" padding="lg">
                    <header>
                      <h3>{room.name ?? 'Chambre'}</h3>
                      <Badge tone={isAvailable ? 'success' : 'warning'}>{statusLabel}</Badge>
                    </header>
                    <p>
                      Capacité : {room.maxGuests === undefined
                        ? 'non renseignée'
                        : `${room.maxGuests} personne${room.maxGuests > 1 ? 's' : ''}`}
                    </p>
                    <p>Prix par nuit : <strong>{formatPrice(room.pricePerNight)}</strong></p>
                    <p>Total du séjour : <strong>{formatPrice(room.totalPrice)}</strong></p>
                    <Button
                      type="button"
                      variant={canReserve ? 'primary' : 'secondary'}
                      disabled={!canReserve}
                      onClick={() =>
                        handleReserve(room.roomTypeId, room.name, room.totalPrice)
                      }
                    >
                      Réserver <ArrowRight size={17} />
                    </Button>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}
      </section>
    </>
  )
}
