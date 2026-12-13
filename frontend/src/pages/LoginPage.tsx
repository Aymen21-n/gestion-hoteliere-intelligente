import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getStaffHomePath } from '@/auth/staffAccess'
import { useAuth } from '@/auth/useAuth'
import { Button, Input, ThemeToggle } from '@/components/ui'

type LoginReturnLocation = {
  pathname: string
  search?: string
  hash?: string
}

type LoginLocationState = {
  from?: LoginReturnLocation
}

export default function LoginPage() {
  const { isAuthenticated, isLoading, login, role } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const returnLocation = (location.state as LoginLocationState | null)?.from
  const clientReturnTo = returnLocation &&
    (returnLocation.pathname === '/client' || returnLocation.pathname.startsWith('/client/'))
    ? `${returnLocation.pathname}${returnLocation.search ?? ''}${returnLocation.hash ?? ''}`
    : '/client'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (isAuthenticated && role) {
      navigate(
        role === 'CLIENT' ? clientReturnTo : getStaffHomePath(role),
        { replace: true },
      )
    }
  }, [isAuthenticated, role, navigate, clientReturnTo])

  if (isLoading) {
    return <p role="status">Vérification de la session…</p>
  }

  if (isAuthenticated && role) {
    return <p role="status">Redirection…</p>
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const authenticatedRole = await login(username, password)
      navigate(
        authenticatedRole === 'CLIENT'
          ? clientReturnTo
          : getStaffHomePath(authenticatedRole),
        { replace: true },
      )
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : 'La connexion a échoué. Veuillez réessayer.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page" id="main-content">
      <a className="skip-link" href="#login-form">Aller au formulaire de connexion</a>
      <section className="login-visual" aria-label="L'élégance d'un séjour chez Maison Aurelia">
        <div className="login-visual__art" aria-hidden="true">
          <div className="login-visual__arch login-visual__arch--back" />
          <div className="login-visual__arch login-visual__arch--front" />
          <div className="login-visual__horizon" />
          <div className="login-visual__plant login-visual__plant--one" />
          <div className="login-visual__plant login-visual__plant--two" />
          <span className="login-visual__sun" />
        </div>
        <NavBrand />
        <div className="login-visual__copy">
          <span className="login-eyebrow"><span /> L’ART DE RECEVOIR</span>
          <h2>Le luxe discret<br />d’un séjour <em>inoubliable.</em></h2>
          <p>Un lieu pensé pour le calme, le confort et les instants qui comptent.</p>
        </div>
        <p className="login-visual__caption">48°51’24.0”N &nbsp; 2°21’08.0”E <span>PARIS · FRANCE</span></p>
      </section>
      <section className="login-panel">
        <div className="login-panel__top">
          <NavBrand compact />
          <ThemeToggle />
        </div>
        <div className="login-form-wrap">
          <span className="login-form__icon"><KeyRound size={20} /></span>
          <p className="login-eyebrow login-eyebrow--muted">ESPACE PERSONNEL</p>
          <h1>Bienvenue <em>chez vous.</em></h1>
          <p className="login-form__intro">Connectez-vous pour retrouver votre espace Maison Aurelia.</p>
          <form className="login-form" id="login-form" onSubmit={handleSubmit}>
            <Input
              id="username"
              label="Nom d'utilisateur ou adresse e-mail"
              type="text"
              autoComplete="username"
              hint="Les clients peuvent utiliser l'adresse e-mail de leur compte."
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
            <Input
              id="password"
              label="Mot de passe"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {error && <p className="login-error" role="alert">{error}</p>}
            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting ? 'Connexion…' : <>Accéder à mon espace <ArrowRight size={17} /></>}
            </Button>
          </form>
          <p>Pas encore de compte ? <Link to="/register">Créer un compte</Link></p>
          <p className="login-security"><ShieldCheck size={16} /> Votre espace est sécurisé et confidentiel.</p>
        </div>
        <footer className="login-panel__footer">
          <span>© Maison Aurelia</span>
          <span>Une attention, toujours.</span>
        </footer>
      </section>
    </main>
  )
}

function NavBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup login-brand${compact ? ' login-brand--compact' : ''}`}>
      <span className="brand-mark"><span /></span>
      <span className="brand-name">Maison <em>Aurelia</em><small>HOSPITALITÉ &amp; SÉRÉNITÉ</small></span>
    </div>
  )
}
