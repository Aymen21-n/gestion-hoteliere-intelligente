import { useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowRight, BedDouble, Search, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatCurrency } from '@/lib/formatCurrency'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
} from '@/components/ui'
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
  return formatCurrency(value)
}

function getNights(checkIn: string, checkOut: string) {
  const start = Date.parse(`${checkIn}T00:00:00Z`)
  const end = Date.parse(`${checkOut}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.round((end - start) / 86_400_000)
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
    roomCapacity: number | undefined,
    estimatedTotal: number | undefined,
  ) {
    if (roomTypeId === undefined || !search) return

    const params = new URLSearchParams({
      roomTypeId: String(roomTypeId),
      checkIn: search.checkIn,
      checkOut: search.checkOut,
      guests: String(search.guests),
      roomName: roomName ?? '',
      roomCapacity: String(roomCapacity ?? ''),
      estimatedTotal: estimatedTotal === undefined ? '' : String(estimatedTotal),
    })
    navigate(`/client/reserver?${params.toString()}`)
  }

  return (
    <>
      <section className="relative" aria-labelledby="availability-hero-title">
        <div
          className="relative overflow-hidden px-4 pb-14 pt-12 sm:px-8"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--color-chart-1) 18%, var(--color-surface)), color-mix(in srgb, var(--color-chart-2) 12%, var(--color-surface)))',
            color: 'var(--color-text)',
          }}
        >
          <div className="mx-auto max-w-6xl">
            <div className="max-w-2xl">
              <p className="login-eyebrow">VOTRE PROCHAIN SÉJOUR</p>
              <h1 id="availability-hero-title" className="mt-3 text-3xl font-semibold sm:text-4xl">
                L’art de se sentir chez soi.
              </h1>
              <p className="mt-3 max-w-xl">
                Choisissez vos dates et laissez-nous trouver la chambre qui vous ressemble.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-8 max-w-6xl px-4 sm:px-8">
          <Card padding="md">
            <form
              className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={handleSubmit}
            >
              <Input
                id="availability-check-in"
                label="Arrivée"
                type="date"
                required
                min={formatDate(new Date())}
                value={checkIn}
                className="min-h-11"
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
                className="min-h-11"
                onChange={(event) => setCheckOut(event.target.value)}
              />
              <Input
                id="availability-guests"
                label="Personnes"
                type="number"
                min={1}
                step={1}
                required
                value={guests}
                className="min-h-11"
                onChange={(event) => setGuests(event.target.value)}
              />
              <Button
                type="submit"
                size="lg"
                fullWidth
                className="min-h-11"
                disabled={availability.isFetching}
              >
                {availability.isFetching ? 'Recherche…' : <>Rechercher <Search size={17} /></>}
              </Button>
            </form>
          </Card>
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-8" aria-label="Résultats de la recherche">
        <PageHeader
          eyebrow="SÉLECTION HOTELIA"
          title="Les chambres disponibles"
          description="Des espaces soigneusement pensés pour la douceur de votre séjour."
        />

        {!search && (
          <Card padding="lg" className="mx-auto mt-6 max-w-2xl text-center">
            <EmptyState
              icon={<BedDouble size={30} />}
              title="Trouvez votre chambre"
              description="Indiquez vos dates et le nombre de personnes pour découvrir les chambres disponibles."
            />
          </Card>
        )}

        {search && availability.isPending && (
          <div
            className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
            role="status"
            aria-label="Chargement des chambres"
            aria-busy="true"
          >
            <p className="sr-only">Nous recherchons les chambres disponibles pour votre séjour…</p>
            {Array.from({ length: 3 }, (_, index) => (
              <Card key={index} as="article" padding="sm" aria-hidden="true">
                <div className="space-y-4">
                  <Skeleton variant="rect" className="aspect-[4/3] w-full" />
                  <Skeleton variant="text" className="w-3/4" />
                  <Skeleton variant="text" className="w-1/2" />
                  <Skeleton variant="rect" className="h-10 w-full" />
                </div>
              </Card>
            ))}
          </div>
        )}

        {search && availability.isError && (
          <Card padding="lg" className="mx-auto mt-6 max-w-2xl text-center">
            <div role="alert">
              <EmptyState
                icon={<AlertCircle size={30} />}
                title="La recherche n’a pas abouti"
                description={availability.error instanceof Error
                  ? availability.error.message
                  : 'Une erreur est survenue. Veuillez réessayer.'}
              />
            </div>
          </Card>
        )}

        {search && availability.isSuccess && availability.data.length === 0 && (
          <Card padding="lg" className="mx-auto mt-6 max-w-2xl text-center">
            <EmptyState
              icon={<Search size={30} />}
              title="Aucune chambre disponible"
              description="Aucune chambre ne correspond à ces dates et à ce nombre de personnes. Essayez d’autres dates ou un autre nombre de personnes."
            />
          </Card>
        )}

        {search && availability.isSuccess && availability.data.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {availability.data.map((room, index) => {
              const isAvailable = typeof room.available === 'number' && room.available > 0
              const canReserve = isAvailable && room.roomTypeId !== undefined
              const statusLabel = typeof room.available !== 'number'
                ? 'Disponibilité non renseignée'
                : isAvailable
                  ? room.available === 1
                    ? 'Dernière chambre'
                    : `${room.available} chambres disponibles`
                  : 'Complet'
              const nights = getNights(search.checkIn, search.checkOut)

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
                  <Card as="article" padding="sm" className="h-full">
                    <div className="flex h-full flex-col gap-4">
                      <div
                        className="relative flex aspect-[4/3] items-start justify-end p-3"
                        style={{
                          background:
                            'linear-gradient(135deg, color-mix(in srgb, var(--color-chart-1) 24%, var(--color-surface)), color-mix(in srgb, var(--color-chart-3) 18%, var(--color-surface)))',
                        }}
                      >
                        <Badge tone={room.available === 1 ? 'warning' : isAvailable ? 'success' : 'neutral'}>
                          {statusLabel}
                        </Badge>
                      </div>
                      <div className="flex flex-1 flex-col gap-3">
                        <h2 className="text-xl font-semibold">{room.name ?? 'Chambre'}</h2>
                        <p className="flex items-center gap-2">
                          <Users size={18} aria-hidden="true" />
                          {room.maxGuests === undefined
                            ? 'Capacité non renseignée'
                            : `${room.maxGuests} personne${room.maxGuests > 1 ? 's' : ''}`}
                        </p>
                        <div>
                          <p className="text-2xl font-semibold">
                            {formatPrice(room.pricePerNight)}
                            <span className="ml-1 text-sm font-normal">/nuit</span>
                          </p>
                          <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
                            Total pour {nights} nuit{nights > 1 ? 's' : ''} : {formatPrice(room.totalPrice)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant={canReserve ? 'primary' : 'secondary'}
                          fullWidth
                          className="mt-auto"
                          disabled={!canReserve}
                          onClick={() =>
                            handleReserve(
                              room.roomTypeId,
                              room.name,
                              room.maxGuests,
                              room.totalPrice,
                            )
                          }
                        >
                          Réserver <ArrowRight size={17} />
                        </Button>
                      </div>
                    </div>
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
