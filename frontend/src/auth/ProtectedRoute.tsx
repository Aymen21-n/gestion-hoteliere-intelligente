import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { components } from '@/api/schema'
import { getStaffHomePath } from './staffAccess'
import { useAuth } from './useAuth'

type Role = components['schemas']['Role']

type ProtectedRouteProps = {
  allowedRoles?: Role[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, role } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <p role="status">Vérification de la session…</p>
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    const destination =
      role && role !== 'CLIENT' ? getStaffHomePath(role) : '/403'
    return <Navigate to={destination} replace />
  }

  return <Outlet />
}
