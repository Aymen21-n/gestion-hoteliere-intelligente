import { useQuery } from '@tanstack/react-query'
import { client, unwrap } from '@/api'

export type PublicAvailabilitySearch = {
  checkIn: string
  checkOut: string
  guests: number
}

export function usePublicAvailability(search: PublicAvailabilitySearch | null) {
  return useQuery({
    queryKey: ['public-availability', search],
    queryFn: () => {
      if (!search) {
        throw new Error('Une recherche de disponibilités est nécessaire.')
      }

      return unwrap(
        client.GET('/api/public/availability', {
          params: {
            query: {
              checkIn: search.checkIn,
              checkOut: search.checkOut,
              guests: search.guests,
            },
          },
        }),
      )
    },
    enabled: search !== null,
  })
}
