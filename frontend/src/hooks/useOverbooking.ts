import { useMutation } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type OverbookingRequest = components['schemas']['OverbookingRequest']
export type OverbookingRecommendation =
  components['schemas']['OverbookingRecommendation']
export type OverbookingSimulationRequest =
  components['schemas']['SimulationRequest']

export function useOverbookingRecommendation() {
  return useMutation({
    mutationFn: (request: OverbookingRequest) =>
      unwrap(
        client.POST('/api/overbooking/recommendation', {
          body: request,
        }),
      ),
  })
}

export function useOverbookingSimulation() {
  return useMutation({
    mutationFn: (request: OverbookingSimulationRequest) =>
      unwrap(
        client.POST('/api/simulations/overbooking', {
          body: request,
        }),
      ),
  })
}
