import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/auth/ProtectedRoute'
import { useAuth } from '@/auth/useAuth'
import type { components } from '@/api/schema'
import ClientLayout from '@/layouts/ClientLayout'
import StaffLayout from '@/layouts/StaffLayout'
import LoginPage from '@/pages/LoginPage'
import ClientAvailabilityPage from '@/pages/client/AvailabilityPage'
import ClientProfilePage from '@/pages/client/ProfilePage'
import ClientReservationsPage from '@/pages/client/ReservationsPage'
import ClientsPage from '@/pages/staff/ClientsPage'
import DashboardPage from '@/pages/staff/DashboardPage'
import OverbookingPage from '@/pages/staff/OverbookingPage'
import PaymentsPage from '@/pages/staff/PaymentsPage'
import ReservationsPage from '@/pages/staff/ReservationsPage'
import RoomsPage from '@/pages/staff/RoomsPage'
import SimulationPage from '@/pages/staff/SimulationPage'
import ForecastPage from '@/pages/staff/ForecastPage'

type Role = components['schemas']['Role']

const staffRoles: Role[] = ['RECEPTIONIST', 'MANAGER', 'ADMIN']

function HomeRedirect() {
  const { isAuthenticated, isLoading, role } = useAuth()

  if (isLoading) {
    return <p role="status">Vérification de la session…</p>
  }

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />
  }

  return <Navigate to={role === 'CLIENT' ? '/client' : '/staff'} replace />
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
      <Route path="/403" element={<ForbiddenPage />} />
      <Route element={<ProtectedRoute allowedRoles={staffRoles} />}>
        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="reservations" element={<ReservationsPage />} />
          <Route path="chambres" element={<RoomsPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="overbooking" element={<OverbookingPage />} />
          <Route path="simulation" element={<SimulationPage />} />
          <Route path="prevision" element={<ForecastPage />} />
          <Route path="paiements" element={<PaymentsPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute allowedRoles={['CLIENT']} />}>
        <Route path="/client" element={<ClientLayout />}>
          <Route index element={<ClientAvailabilityPage />} />
          <Route path="mes-reservations" element={<ClientReservationsPage />} />
          <Route path="profil" element={<ClientProfilePage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
