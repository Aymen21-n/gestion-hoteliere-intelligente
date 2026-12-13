import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type ClientRequest = components['schemas']['ClientRequest']

export const CLIENTS_PAGE_SIZE = 10

export function useClients(page: number, query: string) {
  return useQuery({
    queryKey: ['clients', page, query],
    queryFn: () =>
      unwrap(
        client.GET('/api/clients', {
          params: {
            query: {
              page,
              size: CLIENTS_PAGE_SIZE,
              q: query || undefined,
            },
          },
        }),
      ),
  })
}

export function useCreateClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (clientData: ClientRequest) =>
      unwrap(client.POST('/api/clients', { body: clientData })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients'] }),
  })
}

export function useUpdateClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, clientData }: { id: number; clientData: ClientRequest }) =>
      unwrap(
        client.PUT('/api/clients/{id}', {
          params: { path: { id } },
          body: clientData,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients'] }),
  })
}

export function useDeleteClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) =>
      unwrap(client.DELETE('/api/clients/{id}', { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients'] }),
  })
}
