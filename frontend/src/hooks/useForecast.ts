import { useQuery } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type OccupancyForecastDay =
  components['schemas']['OccupancyForecastDay']

export function useOccupancyForecast(from: string, days = 30) {
  return useQuery({
    queryKey: ['occupancy-forecast', from, days],
    queryFn: () =>
      unwrap(
        client.GET('/api/forecast/occupancy', {
          params: { query: { from, days } },
        }),
      ),
    enabled: Boolean(from),
  })
}
