import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type Reservation = components['schemas']['Reservation']
export type ReservationRequest = components['schemas']['ReservationRequest']
export type ReservationStatus = components['schemas']['ReservationStatus']
export type RiskLevel = components['schemas']['RiskLevel']

export type ReservationFilters = {
  status?: ReservationStatus
  clientId?: number
  arrivalFrom?: string
  arrivalTo?: string
  riskLevel?: RiskLevel
}

export const RESERVATIONS_PAGE_SIZE = 10

export function useReservations(page: number, filters: ReservationFilters) {
  return useQuery({
    queryKey: ['reservations', page, filters],
    queryFn: () =>
      unwrap(
        client.GET('/api/reservations', {
          params: {
            query: {
              page,
              size: RESERVATIONS_PAGE_SIZE,
              ...filters,
            },
          },
        }),
      ),
  })
}

export function useReservation(id: number | undefined) {
  return useQuery({
    queryKey: ['reservation', id],
    enabled: id !== undefined,
    queryFn: () => {
      if (id === undefined) {
        throw new Error('Une réservation doit être sélectionnée.')
      }

      return unwrap(
        client.GET('/api/reservations/{id}', { params: { path: { id } } }),
      )
    },
  })
}

export function useReservationClients() {
  return useQuery({
    queryKey: ['reservation-clients'],
    queryFn: () =>
      unwrap(
        client.GET('/api/clients', {
          params: { query: { page: 0, size: 100 } },
        }),
      ),
  })
}

export function useReservationRoomTypes() {
  return useQuery({
    queryKey: ['reservation-room-types'],
    queryFn: () => unwrap(client.GET('/api/room-types')),
  })
}

export function useAvailableReservationRooms(roomTypeId: number | undefined) {
  return useQuery({
    queryKey: ['reservation-available-rooms', roomTypeId],
    enabled: roomTypeId !== undefined,
    queryFn: () =>
      unwrap(
        client.GET('/api/rooms', {
          params: {
            query: {
              page: 0,
              size: 100,
              roomTypeId,
              status: 'AVAILABLE',
            },
          },
        }),
      ),
  })
}

export function useCreateReservation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (reservation: ReservationRequest) =>
      unwrap(client.POST('/api/reservations', { body: reservation })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['reservations'] }),
  })
}

export function useCancelReservation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      unwrap(
        client.POST('/api/reservations/{id}/cancel', {
          params: { path: { id } },
          body: { reason },
        }),
      ),
    onSuccess: (_reservation, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] })
      queryClient.invalidateQueries({ queryKey: ['reservation', id] })
    },
  })
}

export function useRecomputeReservationPrediction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) =>
      unwrap(
        client.POST('/api/reservations/{id}/prediction', {
          params: { path: { id } },
        }),
      ),
    onSuccess: (_prediction, id) => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] })
      queryClient.invalidateQueries({ queryKey: ['reservation', id] })
    },
  })
}
