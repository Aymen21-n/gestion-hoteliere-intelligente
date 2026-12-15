import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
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
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)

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
      const status = getErrorStatus(loginError)
      if (status === 401) {
        setError('Identifiant ou mot de passe incorrect. Vérifiez vos informations et réessayez.')
      } else if (loginError instanceof TypeError) {
        setError('Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.')
      } else {
        setError(
          loginError instanceof Error
            ? loginError.message
            : 'La connexion a échoué. Veuillez réessayer.',
        )
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page" id="main-content">
      <a className="skip-link" href="#login-form">Aller au formulaire de connexion</a>
      <section className="login-visual" aria-label="Hotelia, gestion hôtelière et prévision des annulations">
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
          <span className="login-eyebrow"><span /> L’HÔTELLERIE, EN UN TEMPS D’AVANCE</span>
          <h2>Une gestion plus sereine,<br /><em>des séjours réussis.</em></h2>
          <p>Pilotez votre hôtel et anticipez les annulations pour mieux accueillir chaque client.</p>
        </div>
        <p className="login-visual__caption">GESTION HÔTELIÈRE <span>PRÉVISION DES ANNULATIONS</span></p>
      </section>
      <section className="login-panel">
        <div className="login-panel__top">
          <NavBrand compact />
          <ThemeToggle />
        </div>
        <div className="login-form-wrap">
          <p className="login-eyebrow login-eyebrow--muted">ESPACE DE CONNEXION</p>
          <h1>Bienvenue sur Hotelia.</h1>
          <p className="login-form__intro">Connectez-vous pour accéder à votre espace hôtelier.</p>
          <form
            className="login-form"
            id="login-form"
            onSubmit={handleSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}
          >
            <Input
              id="username"
              label="Nom d'utilisateur ou adresse e-mail"
              type="text"
              autoComplete="username"
              hint="Les clients peuvent utiliser l'adresse e-mail de leur compte."
              required
              autoFocus
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
            <Input
              id="password"
              label="Mot de passe"
              type={isPasswordVisible ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              endAdornment={
                <button
                  type="button"
                  className="ui-button ui-button--ghost ui-button--sm ui-input__action"
                  aria-label={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-controls="password"
                  aria-pressed={isPasswordVisible}
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                >
                  {isPasswordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              }
            />
            <Button type="submit" fullWidth disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? 'Connexion…' : <>Accéder à mon espace <ArrowRight size={17} /></>}
            </Button>
          </form>
          {error && <p className="login-error" role="alert">{error}</p>}
          <p
            className="login-form__register"
            style={{
              marginBlockStart: 'var(--space-6)',
              marginBlockEnd: 0,
              textAlign: 'center',
              color: 'var(--color-text-muted)',
            }}
          >
            <small>Pas encore de compte ?{' '}
            <Link
              to="/register"
              style={{ color: 'var(--color-accent)', textDecoration: 'none' }}
              onMouseEnter={(event) => { event.currentTarget.style.textDecoration = 'underline' }}
              onMouseLeave={(event) => { event.currentTarget.style.textDecoration = 'none' }}
              onFocus={(event) => { event.currentTarget.style.textDecoration = 'underline' }}
              onBlur={(event) => { event.currentTarget.style.textDecoration = 'none' }}
            >
              Créer un compte
            </Link></small>
          </p>
          <p className="login-security" style={{ marginBlockStart: 'var(--space-6)' }}>
            <ShieldCheck size={16} /> Votre espace est sécurisé et confidentiel.
          </p>
        </div>
        <footer className="login-panel__footer">
          <span>© Hotelia</span>
          <span>L’hôtellerie, en toute sérénité.</span>
        </footer>
      </section>
    </main>
  )
}

function NavBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup login-brand${compact ? ' login-brand--compact' : ''}`}>
      <span className="brand-mark"><span /></span>
      <span className="brand-name">Hotelia<small>GESTION HÔTELIÈRE</small></span>
    </div>
  )
}

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined

  if ('status' in error && typeof error.status === 'number') {
    return error.status
  }

  if (
    'response' in error &&
    typeof error.response === 'object' &&
    error.response !== null &&
    'status' in error.response &&
    typeof error.response.status === 'number'
  ) {
    return error.response.status
  }

  return undefined
}
