import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type RoomRequest = components['schemas']['RoomRequest']
export type RoomTypeRequest = components['schemas']['RoomTypeRequest']

export function useRoomTypes(enabled = true) {
  return useQuery({
    queryKey: ['room-types'],
    queryFn: () => unwrap(client.GET('/api/room-types')),
    enabled,
  })
}

export function useRooms(page: number) {
  return useQuery({
    queryKey: ['rooms', page],
    queryFn: () =>
      unwrap(
        client.GET('/api/rooms', {
          params: { query: { page, size: 100 } },
        }),
      ),
  })
}

export function useCreateRoom() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (room: RoomRequest) =>
      unwrap(client.POST('/api/rooms', { body: room })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  })
}

export function useUpdateRoom() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, room }: { id: number; room: RoomRequest }) =>
      unwrap(client.PUT('/api/rooms/{id}', { params: { path: { id } }, body: room })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  })
}

export function useDeleteRoom() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) =>
      unwrap(client.DELETE('/api/rooms/{id}', { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rooms'] }),
  })
}

export function useCreateRoomType() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (roomType: RoomTypeRequest) =>
      unwrap(client.POST('/api/room-types', { body: roomType })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-types'] })
      queryClient.invalidateQueries({ queryKey: ['reservation-room-types'] })
    },
  })
}

export function useUpdateRoomType() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, roomType }: { id: number; roomType: RoomTypeRequest }) =>
      unwrap(
        client.PUT('/api/room-types/{id}', {
          params: { path: { id } },
          body: roomType,
        }),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-types'] })
      queryClient.invalidateQueries({ queryKey: ['reservation-room-types'] })
      queryClient.invalidateQueries({ queryKey: ['rooms'] })
    },
  })
}

export function useDeleteRoomType() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) =>
      unwrap(client.DELETE('/api/room-types/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-types'] })
      queryClient.invalidateQueries({ queryKey: ['reservation-room-types'] })
      queryClient.invalidateQueries({ queryKey: ['rooms'] })
    },
  })
}
