import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/auth/ProtectedRoute'
import { useAuth } from '@/auth/useAuth'
import {
  getStaffHomePath,
  STAFF_PAGE_ACCESS,
  STAFF_ROLES,
} from '@/auth/staffAccess'
import ClientLayout from '@/layouts/ClientLayout'
import StaffLayout from '@/layouts/StaffLayout'
import LoginPage from '@/pages/LoginPage'
import ClientRegistrationPage from '@/pages/ClientRegistrationPage'
import ClientAvailabilityPage from '@/pages/client/AvailabilityPage'
import ClientProfilePage from '@/pages/client/ProfilePage'
import ClientReservationsPage from '@/pages/client/ReservationsPage'
import ReservationDraftPage from '@/pages/client/ReservationDraftPage'
import ClientsPage from '@/pages/staff/ClientsPage'
import DashboardPage from '@/pages/staff/DashboardPage'
import OverbookingPage from '@/pages/staff/OverbookingPage'
import ReservationsPage from '@/pages/staff/ReservationsPage'
import RoomsPage from '@/pages/staff/RoomsPage'
import SimulationPage from '@/pages/staff/SimulationPage'
import ForecastPage from '@/pages/staff/ForecastPage'
import UsersPage from '@/pages/staff/UsersPage'
import ProfilePage from '@/pages/staff/ProfilePage'

function HomeRedirect() {
  const { isAuthenticated, isLoading, role } = useAuth()

  if (isLoading) {
    return <p role="status">Vérification de la session…</p>
  }

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />
  }

  return (
    <Navigate
      to={role === 'CLIENT' ? '/client' : getStaffHomePath(role)}
      replace
    />
  )
}

function ForbiddenPage() {
  return (
    <main className="public-page">
      <h1>Accès refusé</h1>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="public-page">
      <h1>Page introuvable</h1>
    </main>
  )
}

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<ClientRegistrationPage />} />
      <Route path="/403" element={<ForbiddenPage />} />
      <Route element={<ProtectedRoute allowedRoles={STAFF_ROLES} />}>
        <Route path="/staff" element={<StaffLayout />}>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.dashboard.roles} />}>
            <Route index element={<DashboardPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.reservations.roles} />}>
            <Route path="reservations" element={<ReservationsPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.rooms.roles} />}>
            <Route path="chambres" element={<RoomsPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.clients.roles} />}>
            <Route path="clients" element={<ClientsPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.overbooking.roles} />}>
            <Route path="overbooking" element={<OverbookingPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.simulation.roles} />}>
            <Route path="simulation" element={<SimulationPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.forecast.roles} />}>
            <Route path="prevision" element={<ForecastPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.users.roles} />}>
            <Route path="utilisateurs" element={<UsersPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={STAFF_PAGE_ACCESS.profile.roles} />}>
            <Route path="profil" element={<ProfilePage />} />
          </Route>
        </Route>
      </Route>
      <Route element={<ProtectedRoute allowedRoles={['CLIENT']} />}>
        <Route path="/client" element={<ClientLayout />}>
          <Route index element={<ClientAvailabilityPage />} />
          <Route path="reserver" element={<ReservationDraftPage />} />
          <Route path="mes-reservations" element={<ClientReservationsPage />} />
          <Route path="profil" element={<ClientProfilePage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
