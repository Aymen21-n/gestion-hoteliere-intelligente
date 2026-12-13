import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'

export default function ClientLayout() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="client-main">
      <header className="client-header">
        <nav className="client-navigation" aria-label="Navigation client">
          <NavLink
            to="/client"
            end
            className={({ isActive }) => (isActive ? 'active' : undefined)}
          >
            Rechercher
          </NavLink>
          <NavLink
            to="/client/mes-reservations"
            className={({ isActive }) => (isActive ? 'active' : undefined)}
          >
            Mes réservations
          </NavLink>
          <NavLink
            to="/client/profil"
            className={({ isActive }) => (isActive ? 'active' : undefined)}
          >
            Profil
          </NavLink>
        </nav>
        <button type="button" onClick={handleLogout}>
          Déconnexion
        </button>
      </header>
      <main className="workspace-content">
        <Outlet />
      </main>
    </div>
  )
}
