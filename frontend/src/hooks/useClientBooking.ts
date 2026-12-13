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
  })
}

export function useConfirmMyPayment() {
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
