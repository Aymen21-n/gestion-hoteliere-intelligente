import { useQuery } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type KpiMetric = components['schemas']['KpiMetric']

export function useKpiSummary(from: string, to: string) {
  return useQuery({
    queryKey: ['kpi', 'summary', from, to],
    queryFn: () =>
      unwrap(
        client.GET('/api/kpi/summary', {
          params: { query: { from, to } },
        }),
      ),
  })
}

export function useKpiTimeSeries(
  metric: KpiMetric,
  from: string,
  to: string,
  granularity: 'DAY' | 'WEEK' | 'MONTH',
  roomTypeId?: number,
) {
  return useQuery({
    queryKey: ['kpi', 'timeseries', metric, from, to, granularity, roomTypeId],
    queryFn: () =>
      unwrap(
        client.GET('/api/kpi/timeseries', {
          params: {
            query: { metric, from, to, granularity, roomTypeId },
          },
        }),
      ),
  })
}

export function useKpiDistribution(from: string, to: string) {
  return useQuery({
    queryKey: ['kpi', 'distribution', from, to],
    queryFn: () =>
      unwrap(
        client.GET('/api/kpi/distribution', {
          params: { query: { from, to } },
        }),
      ),
  })
}
