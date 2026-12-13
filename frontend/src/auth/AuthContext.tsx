import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { client, setUnauthorizedHandler, unwrap } from '@/api'
import type { components } from '@/api/schema'
import { clearToken, getToken, setToken } from './tokenStorage'

type User = components['schemas']['User']
type Role = components['schemas']['Role']
type LoginResponse = components['schemas']['LoginResponse']
type ClientRegistrationRequest = components['schemas']['ClientRegistrationRequest']

type AuthContextValue = {
  user: User | null
  token: string | null
  role: Role | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<Role>
  registerClient: (registration: ClientRegistrationRequest) => Promise<Role>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

type AuthProviderProps = {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [token, setTokenState] = useState<string | null>(() => getToken())
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(token))

  const logout = useCallback(() => {
    clearToken()
    setTokenState(null)
    setUser(null)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(() => {})
  }, [logout])

  useEffect(() => {
    const storedToken = getToken()
    if (!storedToken) {
      setIsLoading(false)
      return
    }

    let active = true
    unwrap(client.GET('/api/auth/me'))
      .then((currentUser) => {
        if (active) setUser(currentUser)
      })
      .catch(() => {
        if (active) logout()
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [logout])

  const establishSession = useCallback(async (response: LoginResponse) => {
    if (!response.accessToken) {
      throw new Error('La réponse de connexion ne contient pas de jeton.')
    }

    setToken(response.accessToken)
    setTokenState(response.accessToken)

    let authenticatedUser: User
    try {
      authenticatedUser = response.user?.role
        ? response.user
        : await unwrap(client.GET('/api/auth/me'))
    } catch (error) {
      logout()
      throw error
    }

    if (!authenticatedUser.role) {
      logout()
      throw new Error('Le rôle du compte est manquant.')
    }

    setUser(authenticatedUser)
    return authenticatedUser.role
  }, [logout])

  const login = useCallback(async (username: string, password: string) => {
    const response = await unwrap(
      client.POST('/api/auth/login', {
        body: { username, password },
      }),
    )
    return establishSession(response)
  }, [establishSession])

  const registerClient = useCallback(
    async (registration: ClientRegistrationRequest) => {
      const response = await unwrap(
        client.POST('/api/auth/register-client', {
          body: registration,
        }),
      )
      return establishSession(response)
    },
    [establishSession],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      role: user?.role ?? null,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      registerClient,
      logout,
    }),
    [user, token, isLoading, login, registerClient, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
