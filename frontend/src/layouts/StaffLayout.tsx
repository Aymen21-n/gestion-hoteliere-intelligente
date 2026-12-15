import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import {
  BedDouble,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  DoorOpen,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  UserRoundCog,
  Users,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import {
  canAccessStaffPage,
  STAFF_PAGE_ACCESS,
  type StaffPage,
} from '@/auth/staffAccess'
import { Avatar, Button, ThemeToggle } from '@/components/ui'

const staffLinkGroups: {
  label: string
  links: {
    page: StaffPage
    label: string
    end?: boolean
    icon: LucideIcon
  }[]
}[] = [
  {
    label: 'OPÉRATIONS',
    links: [
      { page: 'dashboard', label: 'Vue d’ensemble', end: true, icon: LayoutDashboard },
      { page: 'reservations', label: 'Réservations', icon: CalendarDays },
      { page: 'rooms', label: 'Chambres', icon: BedDouble },
      { page: 'clients', label: 'Clients', icon: Users },
    ],
  },
  {
    label: 'PILOTAGE',
    links: [
      { page: 'overbooking', label: 'Overbooking', icon: DoorOpen },
      { page: 'simulation', label: 'Simulation', icon: ChartNoAxesCombined },
      { page: 'forecast', label: 'Prévision', icon: ChartNoAxesCombined },
      { page: 'users', label: 'Utilisateurs', icon: UserRoundCog },
    ],
  },
]

export default function StaffLayout() {
  const { logout, role, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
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
        <NavLink className="brand-lockup" to="/staff" aria-label="Hotelia, accueil staff">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">Hotelia<small>HOSPITALITÉ &amp; SÉRÉNITÉ</small></span>
        </NavLink>
        <nav className="staff-navigation" aria-label="Navigation staff">
          {staffLinkGroups.map((group) => {
            const links = group.links.filter(({ page }) => canAccessStaffPage(page, role))
            if (links.length === 0) return null

            return (
              <div className="staff-navigation__group" key={group.label}>
                <p className="staff-navigation__group-label">{group.label}</p>
                {links.map(({ page, label, end, icon: Icon }) => (
                  <NavLink
                    key={page}
                    to={STAFF_PAGE_ACCESS[page].path}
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
              </div>
            )
          })}
        </nav>
        <div className="staff-sidebar__bottom">
          {canAccessStaffPage('profile', role) && (
            <NavLink
              to={STAFF_PAGE_ACCESS.profile.path}
              aria-label={isCollapsed ? 'Mon profil' : undefined}
              title={isCollapsed ? 'Mon profil' : undefined}
              onClick={() => setIsMobileOpen(false)}
              className={({ isActive }) => `staff-navigation__link${isActive ? ' active' : ''}`}
            >
              <UserRound size={19} strokeWidth={1.7} aria-hidden="true" />
              <span>Mon profil</span>
            </NavLink>
          )}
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
            <div className="staff-breadcrumb"><span>Hotelia</span><ChevronLeft size={14} className="breadcrumb-separator" /><strong>Espace hôtelier</strong></div>
          </div>
          <div className="staff-header__actions">
            <ThemeToggle />
            <span className="header-divider" />
            <Link
              className="staff-identity"
              to={STAFF_PAGE_ACCESS.profile.path}
              aria-label={`Ouvrir le profil de ${user?.fullName ?? 'Utilisateur'}`}
            >
              <Avatar name={user?.fullName} />
              <span><strong>{user?.fullName ?? 'Utilisateur'}</strong><small>{role ?? 'Équipe hôtelière'}</small></span>
            </Link>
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
    </div>
  )
}
