import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CalendarDays, Menu, Search, UserRound, X } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Avatar, Button, ThemeToggle } from '@/components/ui'

export default function ClientLayout() {
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="client-main">
      <a className="skip-link" href="#main-content">Aller au contenu</a>
      <header className="client-header">
        <NavLink className="brand-lockup brand-lockup--client" to="/client" aria-label="Hotelia, accueil client">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">Hotelia<small>VOTRE MAISON, LOIN DE CHEZ VOUS</small></span>
        </NavLink>
        <button
          className="mobile-menu-toggle client-menu-toggle"
          type="button"
          aria-label={isMobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={isMobileOpen}
          onClick={() => setIsMobileOpen((open) => !open)}
        >
          {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={`client-navigation${isMobileOpen ? ' client-navigation--open' : ''}`} aria-label="Navigation client">
          <NavLink to="/client" end onClick={() => setIsMobileOpen(false)} className={({ isActive }) => isActive ? 'active' : undefined}>
            <Search size={17} aria-hidden="true" /> Rechercher
          </NavLink>
          <NavLink to="/client/mes-reservations" onClick={() => setIsMobileOpen(false)} className={({ isActive }) => isActive ? 'active' : undefined}>
            <CalendarDays size={17} aria-hidden="true" /> Mes réservations
          </NavLink>
          <NavLink to="/client/profil" onClick={() => setIsMobileOpen(false)} className={({ isActive }) => isActive ? 'active' : undefined}>
            <UserRound size={17} aria-hidden="true" /> Profil
          </NavLink>
        </nav>
        <div className="client-header__actions">
          <ThemeToggle />
          <span className="header-divider" />
          <div className="client-identity">
            <Avatar name={user?.fullName} />
            <span>{user?.fullName ?? 'Mon espace'}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>Déconnexion</Button>
        </div>
      </header>
      <main className="workspace-content" id="main-content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            className="page-transition"
            initial={reduceMotion ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
