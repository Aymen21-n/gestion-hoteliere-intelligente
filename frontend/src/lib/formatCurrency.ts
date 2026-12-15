export function formatCurrency(
  value: number,
  currency?: string | null,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat('fr-FR', {
    ...options,
    style: 'currency',
    currency: currency || 'EUR',
  }).format(value)
}
