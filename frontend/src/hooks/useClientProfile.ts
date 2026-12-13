import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type ClientProfile = components['schemas']['ClientProfile']
export type ClientProfileUpdateRequest =
  components['schemas']['ClientProfileUpdateRequest']

export function useMyProfile() {
  return useQuery({
    queryKey: ['my-profile'],
    queryFn: () => unwrap(client.GET('/api/me/profile')),
  })
}

export function useUpdateMyProfile() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (profile: ClientProfileUpdateRequest) =>
      unwrap(client.PUT('/api/me/profile', { body: profile })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-profile'] })
    },
  })
}
