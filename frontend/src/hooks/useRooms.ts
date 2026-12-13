import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type RoomRequest = components['schemas']['RoomRequest']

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
