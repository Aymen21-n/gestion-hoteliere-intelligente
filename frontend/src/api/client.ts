import createClient from 'openapi-fetch'
import type { Middleware } from 'openapi-fetch'
import { getToken } from '@/auth/tokenStorage'
import { env } from '@/lib/env'
import type { paths } from './schema'
import { createNetworkError, toApiRequestError } from './errors'

const publicAuthPaths = new Set(['/api/auth/login', '/api/auth/register-client'])
let unauthorizedHandler: (() => void) | undefined

export const client = createClient<paths>({
  baseUrl: env.VITE_API_URL,
})

const authMiddleware: Middleware = {
  onRequest({ request, schemaPath }) {
    if (publicAuthPaths.has(schemaPath) || schemaPath.startsWith('/api/public/')) {
      return
    }

    const token = getToken()
    if (!token) return

    const headers = new Headers(request.headers)
    headers.set('Authorization', `Bearer ${token}`)
    return new Request(request, { headers })
  },
  onResponse({ response, schemaPath }) {
    if (
      response.status === 401 &&
      !publicAuthPaths.has(schemaPath)
    ) {
      unauthorizedHandler?.()
    }
  },
  onError() {
    return createNetworkError()
  },
}

client.use(authMiddleware)

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

type ApiResponse<T> =
  | { data: T; response: Response }
  | { error: unknown; response: Response }

export async function unwrap<T>(result: Promise<ApiResponse<T>>): Promise<T> {
  try {
    const response = await result
    if ('data' in response) return response.data
    throw toApiRequestError(response.error, response.response.status)
  } catch (error) {
    if (error instanceof Error && error.name === 'ApiRequestError') throw error
    throw createNetworkError()
  }
}
