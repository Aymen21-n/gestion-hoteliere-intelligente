import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Avatar, Badge, Button, Card, PageHeader } from '@/components/ui'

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
          <p role="status">Chargement du profil…</p>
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
          <div className="space-y-2">
            <h2 id="profile-information-heading">Informations personnelles</h2>
            <p role="alert">
              Impossible de charger le profil. La session a peut-être expiré (erreur 401) ;
              reconnectez-vous.
            </p>
          </div>
        </Card>
        <Card as="section" padding="lg" aria-labelledby="profile-session-heading">
          <div className="space-y-2">
            <h2 id="profile-session-heading">Session</h2>
            <p className="text-sm">Gérez votre session sur cet appareil.</p>
          </div>
          <div className="mt-4">
            <Button variant="secondary" onClick={handleLogout}>Déconnexion</Button>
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
              className="h-16 w-16 shrink-0 text-xl"
            />
            <dl className="grid min-w-0 flex-1 grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-xs uppercase tracking-wider">Nom complet</dt>
                <dd className="text-lg">{user.fullName}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs uppercase tracking-wider">Identifiant</dt>
                <dd className="text-lg">{user.username}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs uppercase tracking-wider">Rôle</dt>
                <dd><Badge>{role ?? user.role}</Badge></dd>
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
          <Button variant="secondary" onClick={handleLogout}>Déconnexion</Button>
        </div>
      </Card>
    </section>
  )
}
