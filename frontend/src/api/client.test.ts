// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, setToken } from '@/auth/tokenStorage'
import { ApiRequestError } from './errors'

describe('API client', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let client: typeof import('./client').client
  let setUnauthorizedHandler: typeof import('./client').setUnauthorizedHandler

  beforeEach(async () => {
    vi.resetModules()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    clearToken()
    ;({ client, setUnauthorizedHandler } = await import('./client'))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('ajoute le token sur une route protégée', async () => {
    setToken('test-token')
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await client.GET('/api/auth/me')

    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBe(
      'Bearer test-token',
    )
  })

  it('n’ajoute pas le token sur login', async () => {
    setToken('test-token')
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ accessToken: 'new-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await client.POST('/api/auth/login', {
      body: { username: 'test', password: 'secret' },
    })

    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBeNull()
  })

  it('convertit une erreur 400 avec fieldErrors en ApiRequestError', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 400,
          message: 'Données invalides',
          path: '/api/auth/login',
          fieldErrors: [{ field: 'username', message: 'Requis' }],
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const { unwrap } = await import('./client')
    await expect(
      unwrap(
        client.POST('/api/auth/login', {
          body: { username: '', password: '' },
        }),
      ),
    ).rejects.toMatchObject({
      name: 'ApiRequestError',
      status: 400,
      message: 'Données invalides',
      fieldErrors: [{ field: 'username', message: 'Requis' }],
      path: '/api/auth/login',
    } satisfies Partial<ApiRequestError>)
  })

  it('appelle le handler sur un 401 protégé', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 401, message: 'Non autorisé' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await client.GET('/api/auth/me')

    expect(handler).toHaveBeenCalledOnce()
  })

  it('n’appelle pas le handler sur un 401 login', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 401, message: 'Identifiants invalides' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await client.POST('/api/auth/login', {
      body: { username: 'test', password: 'incorrect' },
    })

    expect(handler).not.toHaveBeenCalled()
  })
})
