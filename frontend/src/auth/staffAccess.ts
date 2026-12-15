import type { components } from '@/api/schema'

type Role = components['schemas']['Role']
export type StaffPage =
  | 'dashboard'
  | 'reservations'
  | 'rooms'
  | 'clients'
  | 'overbooking'
  | 'simulation'
  | 'forecast'
  | 'users'
  | 'profile'

export const STAFF_PAGE_ACCESS: Record<
  StaffPage,
  { path: string; roles: Role[] }
> = {
  dashboard: { path: '/staff', roles: ['MANAGER', 'ADMIN'] },
  reservations: {
    path: '/staff/reservations',
    roles: ['RECEPTIONIST', 'MANAGER', 'ADMIN'],
  },
  rooms: {
    path: '/staff/chambres',
    roles: ['RECEPTIONIST', 'MANAGER', 'ADMIN'],
  },
  clients: {
    path: '/staff/clients',
    roles: ['RECEPTIONIST', 'MANAGER', 'ADMIN'],
  },
  overbooking: {
    path: '/staff/overbooking',
    roles: ['MANAGER', 'ADMIN'],
  },
  simulation: {
    path: '/staff/simulation',
    roles: ['MANAGER', 'ADMIN'],
  },
  forecast: {
    path: '/staff/prevision',
    roles: ['MANAGER', 'ADMIN'],
  },
  users: {
    path: '/staff/utilisateurs',
    roles: ['ADMIN'],
  },
  profile: {
    path: '/staff/profil',
    roles: ['RECEPTIONIST', 'MANAGER', 'ADMIN'],
  },
}

export const STAFF_ROLES: Role[] = [
  'RECEPTIONIST',
  'MANAGER',
  'ADMIN',
]

const STAFF_ROLE_LEVEL: Record<Exclude<Role, 'CLIENT'>, number> = {
  RECEPTIONIST: 1,
  MANAGER: 2,
  ADMIN: 3,
}

export function canAccessStaffPage(page: StaffPage, role: Role | null): boolean {
  return role !== null && STAFF_PAGE_ACCESS[page].roles.includes(role)
}

export function hasMinimumStaffRole(
  role: Role | null,
  minimumRole: Exclude<Role, 'CLIENT'>,
): boolean {
  return (
    role !== null &&
    role !== 'CLIENT' &&
    STAFF_ROLE_LEVEL[role] >= STAFF_ROLE_LEVEL[minimumRole]
  )
}

export function getStaffHomePath(role: Role): string {
  return role === 'RECEPTIONIST'
    ? STAFF_PAGE_ACCESS.reservations.path
    : STAFF_PAGE_ACCESS.dashboard.path
}
