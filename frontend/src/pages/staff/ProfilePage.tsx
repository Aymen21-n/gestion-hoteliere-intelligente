import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Skeleton,
} from '@/components/ui'

export default function ProfilePage() {
  const { isLoading, logout, role, user } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  if (isLoading) {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <PageHeader
          eyebrow="Mon compte"
          title="Mon profil"
          description="Consultez les informations de votre compte"
        />
        <Card as="section" padding="lg">
          <div
            role="status"
            aria-label="Chargement du profil"
            aria-busy="true"
            className="flex flex-col items-start gap-6 sm:flex-row"
          >
            <Skeleton variant="circle" className="size-24 shrink-0" />
            <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2">
              {[1, 2, 3].map((item) => (
                <div key={item} className="space-y-3">
                  <Skeleton className="w-24" />
                  <Skeleton variant="rect" className="h-6 w-40" />
                </div>
              ))}
            </div>
          </div>
        </Card>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <PageHeader
          eyebrow="Mon compte"
          title="Mon profil"
          description="Consultez les informations de votre compte"
        />
        <Card as="section" padding="lg">
          <div role="alert">
            <EmptyState
              title="Informations personnelles indisponibles"
              description="Impossible de charger le profil. La session a peut-être expiré (erreur 401) ; reconnectez-vous."
            />
          </div>
        </Card>
        <Card as="section" padding="lg" aria-labelledby="profile-session-heading">
          <div className="space-y-2">
            <h2 id="profile-session-heading">Session</h2>
            <p className="text-sm">Gérez votre session sur cet appareil.</p>
          </div>
          <div className="mt-4">
            <Button variant="secondary" onClick={handleLogout}>
              Déconnexion
            </Button>
          </div>
        </Card>
      </section>
    )
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Mon compte"
        title="Mon profil"
        description="Consultez les informations de votre compte"
      />
      <Card as="section" padding="lg" aria-labelledby="profile-information-heading">
        <div className="space-y-2">
          <h2 id="profile-information-heading">Informations personnelles</h2>
          <div className="flex flex-col gap-6 sm:flex-row">
            <Avatar
              name={user.fullName}
              className="h-24 w-24 shrink-0 text-3xl"
            />
            <dl className="grid min-w-0 flex-1 grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-xs text-[var(--color-text-muted)]">Nom complet</dt>
                <dd className="m-0 text-lg">{user.fullName}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[var(--color-text-muted)]">Identifiant</dt>
                <dd className="m-0 text-lg">{user.username}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[var(--color-text-muted)]">Rôle</dt>
                <dd className="m-0"><Badge>{role ?? user.role}</Badge></dd>
              </div>
            </dl>
          </div>
        </div>
      </Card>
      <Card as="section" padding="lg" aria-labelledby="profile-session-heading">
        <div className="space-y-2">
          <h2 id="profile-session-heading">Session</h2>
          <p className="text-sm">Déconnectez-vous de votre compte sur cet appareil.</p>
        </div>
        <div className="mt-4">
          <Button variant="secondary" onClick={handleLogout}>
            Déconnexion
          </Button>
        </div>
      </Card>
    </section>
  )
}
