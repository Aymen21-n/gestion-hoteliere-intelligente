import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'
import type { components } from '@/api/schema'

export type ClientReservation =
  components['schemas']['ClientReservation']
export type ClientReservationCreateRequest =
  components['schemas']['ClientReservationCreateRequest']
export type ClientPayment = components['schemas']['Payment']
export type PaymentOption = components['schemas']['PaymentOption']
export type ClientInvoice = components['schemas']['Invoice']

export function useMyReservations() {
  return useQuery({
    queryKey: ['my-reservations'],
    queryFn: () => unwrap(client.GET('/api/me/reservations')),
  })
}

export function useCancelMyReservation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      unwrap(
        client.POST('/api/me/reservations/{id}/cancel', {
          params: { path: { id } },
          body: { reason },
        }),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] })
      queryClient.invalidateQueries({ queryKey: ['my-payments'] })
    },
  })
}

export function useMyPayments() {
  return useQuery({
    queryKey: ['my-payments'],
    queryFn: () => unwrap(client.GET('/api/me/payments')),
  })
}

export function useCreateMyReservation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (reservation: ClientReservationCreateRequest) =>
      unwrap(client.POST('/api/me/reservations', { body: reservation })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] }),
  })
}

export function useCreateMyPayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      reservationId,
      paymentOption,
      idempotencyKey,
    }: {
      reservationId: number
      paymentOption: PaymentOption
      idempotencyKey: string
    }) =>
      unwrap(
        client.POST('/api/me/reservations/{reservationId}/payments', {
          params: {
            path: { reservationId },
            header: { 'Idempotency-Key': idempotencyKey },
          },
          body: { paymentOption },
        }),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-payments'] })
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] })
    },
  })
}

export function useConfirmMyPayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      paymentId,
      testCardNumber,
    }: {
      paymentId: number
      testCardNumber: string
    }) =>
      unwrap(
        client.POST('/api/me/payments/{paymentId}/confirm', {
          params: { path: { paymentId } },
          body: { testCardNumber },
        }),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-payments'] })
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] })
      queryClient.invalidateQueries({ queryKey: ['my-invoices'] })
    },
  })
}

export function useMyInvoices(enabled: boolean) {
  return useQuery({
    queryKey: ['my-invoices'],
    queryFn: () => unwrap(client.GET('/api/me/invoices')),
    enabled,
  })
}

export function useMyInvoicePdf() {
  return useMutation({
    mutationFn: (invoiceId: number) =>
      unwrap(
        client.GET('/api/me/invoices/{invoiceId}/pdf', {
          params: { path: { invoiceId } },
          parseAs: 'blob',
        }),
      ),
  })
}
