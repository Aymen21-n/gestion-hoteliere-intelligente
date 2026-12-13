import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'

const staffLinks = [
  { to: '/staff', label: 'Tableau de bord KPI', end: true },
  { to: '/staff/reservations', label: 'Réservations' },
  { to: '/staff/chambres', label: 'Chambres' },
  { to: '/staff/clients', label: 'Clients' },
  { to: '/staff/overbooking', label: 'Overbooking' },
  { to: '/staff/simulation', label: 'Simulation' },
  { to: '/staff/prevision', label: 'Prévision' },
  { to: '/staff/paiements', label: 'Paiements' },
]

export default function StaffLayout() {
  const { logout, role, user } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="staff-shell">
      <aside className="staff-sidebar">
        <h2>Espace staff</h2>
        <nav className="staff-navigation" aria-label="Navigation staff">
          {staffLinks.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="staff-main">
        <header className="staff-header">
          <div className="staff-identity">
            <span>{user?.fullName ?? 'Utilisateur'}</span>
            <span>{role}</span>
          </div>
          <button type="button" onClick={handleLogout}>
            Déconnexion
          </button>
        </header>
        <main className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
