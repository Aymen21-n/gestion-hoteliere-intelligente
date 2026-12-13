import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BedDouble,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  CircleDollarSign,
  DoorOpen,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
  X,
} from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Avatar, Button, ThemeToggle } from '@/components/ui'

const staffLinks = [
  { to: '/staff', label: 'Vue d’ensemble', end: true, icon: LayoutDashboard },
  { to: '/staff/reservations', label: 'Réservations', icon: CalendarDays },
  { to: '/staff/chambres', label: 'Chambres', icon: BedDouble },
  { to: '/staff/clients', label: 'Clients', icon: Users },
  { to: '/staff/overbooking', label: 'Overbooking', icon: DoorOpen },
  { to: '/staff/simulation', label: 'Simulation', icon: ChartNoAxesCombined },
  { to: '/staff/prevision', label: 'Prévision', icon: ChartNoAxesCombined },
  { to: '/staff/paiements', label: 'Paiements', icon: CircleDollarSign },
]

export default function StaffLayout() {
  const { logout, role, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className={`staff-shell${isCollapsed ? ' staff-shell--collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Aller au contenu</a>
      {isMobileOpen && (
        <button
          className="staff-scrim"
          type="button"
          aria-label="Fermer le menu"
          onClick={() => setIsMobileOpen(false)}
        />
      )}
      <aside className={`staff-sidebar${isMobileOpen ? ' staff-sidebar--open' : ''}`}>
        <NavLink className="brand-lockup" to="/staff" aria-label="Maison Aurelia, accueil staff">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">Maison <em>Aurelia</em><small>HOSPITALITÉ &amp; SÉRÉNITÉ</small></span>
        </NavLink>
        <div className="staff-sidebar__section-label">ESPACE HÔTEL</div>
        <nav className="staff-navigation" aria-label="Navigation staff">
          {staffLinks.map(({ to, label, end, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={isCollapsed ? label : undefined}
              title={isCollapsed ? label : undefined}
              onClick={() => setIsMobileOpen(false)}
              className={({ isActive }) => `staff-navigation__link${isActive ? ' active' : ''}`}
            >
              <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="staff-sidebar__bottom">
          <div className="staff-sidebar__note">
            <span className="staff-sidebar__note-mark">✦</span>
            <span>Le sens du détail,<br />à chaque séjour.</span>
          </div>
          <button
            className="sidebar-collapse"
            type="button"
            aria-label={isCollapsed ? 'Déployer le menu' : 'Rétracter le menu'}
            onClick={() => setIsCollapsed((collapsed) => !collapsed)}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span>Rétracter le menu</span>
          </button>
        </div>
      </aside>
      <div className="staff-main">
        <header className="staff-header">
          <div className="staff-header__leading">
            <button
              className="mobile-menu-toggle"
              type="button"
              aria-label={isMobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={isMobileOpen}
              onClick={() => setIsMobileOpen((open) => !open)}
            >
              {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="staff-breadcrumb"><span>Maison Aurelia</span><ChevronLeft size={14} className="breadcrumb-separator" /><strong>Espace hôtelier</strong></div>
          </div>
          <div className="staff-header__actions">
            <ThemeToggle />
            <span className="header-divider" />
            <div className="staff-identity">
              <Avatar name={user?.fullName} />
              <span><strong>{user?.fullName ?? 'Utilisateur'}</strong><small>{role ?? 'Équipe hôtelière'}</small></span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout}>Déconnexion</Button>
          </div>
        </header>
        <main className="workspace-content" id="main-content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              className="page-transition"
              initial={{ opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}
