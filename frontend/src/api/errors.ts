import type { components } from './schema'

export type ApiError = components['schemas']['ApiError']

const GENERIC_ERROR_MESSAGE =
  'Une erreur est survenue lors de la communication avec le serveur.'

function isApiError(value: unknown): value is ApiError {
  if (typeof value !== 'object' || value === null) return false

  const error = value as Record<string, unknown>
  return (
    typeof error.message === 'string' &&
    (error.status === undefined || typeof error.status === 'number') &&
    (error.path === undefined || typeof error.path === 'string') &&
    (error.fieldErrors === undefined ||
      (Array.isArray(error.fieldErrors) &&
        error.fieldErrors.every(
          (fieldError) =>
            typeof fieldError === 'object' &&
            fieldError !== null &&
            ((fieldError as Record<string, unknown>).field === undefined ||
              typeof (fieldError as Record<string, unknown>).field === 'string') &&
            ((fieldError as Record<string, unknown>).message === undefined ||
              typeof (fieldError as Record<string, unknown>).message === 'string'),
        )))
  )
}

export class ApiRequestError extends Error {
  readonly status: number
  readonly fieldErrors: ApiError['fieldErrors']
  readonly path: string | undefined

  constructor(apiError: ApiError, status = apiError.status ?? 0) {
    super(apiError.message ?? GENERIC_ERROR_MESSAGE)
    this.name = 'ApiRequestError'
    this.status = status
    this.fieldErrors = apiError.fieldErrors
    this.path = apiError.path
  }
}

export function toApiRequestError(value: unknown, status: number): ApiRequestError {
  if (!isApiError(value)) {
    return new ApiRequestError({ message: GENERIC_ERROR_MESSAGE }, status)
  }
  return new ApiRequestError(value, status)
}

export function createNetworkError(): ApiRequestError {
  return new ApiRequestError({ message: GENERIC_ERROR_MESSAGE })
}
