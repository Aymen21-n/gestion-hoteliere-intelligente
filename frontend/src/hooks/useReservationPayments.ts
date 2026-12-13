import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client, unwrap } from '@/api'

export function useReservationPayments(reservationId: number | undefined) {
  return useQuery({
    queryKey: ['reservation-payments', reservationId],
    enabled: reservationId !== undefined,
    queryFn: () => {
      if (reservationId === undefined) {
        throw new Error('Une réservation doit être sélectionnée.')
      }

      return unwrap(
        client.GET('/api/payments/reservations/{reservationId}', {
          params: { path: { reservationId } },
        }),
      )
    },
  })
}

export function useReservationInvoices(reservationId: number | undefined) {
  return useQuery({
    queryKey: ['reservation-invoices', reservationId],
    enabled: reservationId !== undefined,
    queryFn: () => {
      if (reservationId === undefined) {
        throw new Error('Une réservation doit être sélectionnée.')
      }

      return unwrap(
        client.GET('/api/invoices/reservations/{reservationId}', {
          params: { path: { reservationId } },
        }),
      )
    },
  })
}

export function useCreateReservationInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (reservationId: number) =>
      unwrap(
        client.POST('/api/invoices/reservations/{reservationId}', {
          params: { path: { reservationId } },
        }),
      ),
    onSuccess: (_invoice, reservationId) =>
      queryClient.invalidateQueries({
        queryKey: ['reservation-invoices', reservationId],
      }),
  })
}

export function usePaymentRefunds(paymentId: number | undefined) {
  return useQuery({
    queryKey: ['payment-refunds', paymentId],
    enabled: paymentId !== undefined,
    queryFn: () => {
      if (paymentId === undefined) {
        throw new Error('Un paiement doit être sélectionné.')
      }

      return unwrap(
        client.GET('/api/payments/{paymentId}/refunds', {
          params: { path: { paymentId } },
        }),
      )
    },
  })
}

export function useRefundPayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      paymentId,
      reason,
    }: {
      paymentId: number
      reason: string
      reservationId: number
    }) =>
      unwrap(
        client.POST('/api/payments/{paymentId}/refund', {
          params: { path: { paymentId } },
          body: { reason },
        }),
      ),
    onSuccess: (_refund, { paymentId, reservationId }) => {
      queryClient.invalidateQueries({ queryKey: ['payment-refunds', paymentId] })
      queryClient.invalidateQueries({
        queryKey: ['reservation-payments', reservationId],
      })
    },
  })
}

export function useInvoicePdf() {
  return useMutation({
    mutationFn: (invoiceId: number) =>
      unwrap(
        client.GET('/api/invoices/{invoiceId}/pdf', {
          params: { path: { invoiceId } },
          parseAs: 'blob',
        }),
      ),
  })
}
