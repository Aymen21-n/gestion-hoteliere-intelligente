import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { ApiRequestError } from '@/api'
import type { components } from '@/api/schema'
import { Button, Input, ThemeToggle } from '@/components/ui'

type RegistrationRequest = components['schemas']['ClientRegistrationRequest']
type RegistrationField = keyof RegistrationRequest

const fieldLabels: Record<string, RegistrationField> = {
  firstname: 'firstName',
  lastname: 'lastName',
  email: 'email',
  phone: 'phone',
  country: 'country',
  password: 'password',
}

export default function ClientRegistrationPage() {
  const { isAuthenticated, isLoading, registerClient, role } = useAuth()
  const navigate = useNavigate()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (isAuthenticated && role) {
      navigate(role === 'CLIENT' ? '/client' : '/', { replace: true })
    }
  }, [isAuthenticated, role, navigate])

  if (isLoading) {
    return <p role="status">Vérification de la session…</p>
  }

  if (isAuthenticated && role) {
    return <p role="status">Redirection…</p>
  }

  function clearFieldError(field: string) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    if (password !== passwordConfirmation) {
      setFieldErrors({ passwordConfirmation: 'Les mots de passe ne correspondent pas.' })
      return
    }

    setIsSubmitting(true)
    try {
      await registerClient({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        country: country.trim().toUpperCase(),
        password,
      })
      navigate('/client', { replace: true })
    } catch (registrationError) {
      if (
        registrationError instanceof ApiRequestError &&
        registrationError.status === 409
      ) {
        setError(
          'Cette adresse e-mail est déjà utilisée. Connectez-vous ou utilisez une autre adresse.',
        )
      } else if (
        registrationError instanceof ApiRequestError &&
        registrationError.status === 400
      ) {
        const messages: Record<string, string[]> = {}
        const unrecognizedErrors: string[] = []

        for (const fieldError of registrationError.fieldErrors ?? []) {
          const field = fieldError.field
            ? fieldLabels[fieldError.field.split('.').pop()?.toLowerCase() ?? '']
            : undefined
          if (field && fieldError.message) {
            messages[field] = [...(messages[field] ?? []), fieldError.message]
          } else if (fieldError.message) {
            unrecognizedErrors.push(fieldError.message)
          }
        }

        setFieldErrors(
          Object.fromEntries(
            Object.entries(messages).map(([field, fieldMessages]) => [
              field,
              fieldMessages.join(' '),
            ]),
          ),
        )
        setError(
          unrecognizedErrors.length
            ? `Certaines informations sont invalides : ${unrecognizedErrors.join(' ')}`
            : registrationError.fieldErrors?.length
              ? 'Certaines informations sont invalides. Vérifiez les champs signalés.'
              : registrationError.message,
        )
      } else {
        setError(
          registrationError instanceof Error
            ? registrationError.message
            : 'La création du compte a échoué. Veuillez réessayer.',
        )
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page" id="main-content">
      <a className="skip-link" href="#registration-form">Aller au formulaire d’inscription</a>
      <section className="login-visual" aria-label="Maison Aurelia">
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
          <h2>Un séjour<br />à votre <em>image.</em></h2>
          <p>Créez votre espace personnel et retrouvez toutes vos informations en un seul endroit.</p>
        </div>
        <p className="login-visual__caption">48°51’24.0”N &nbsp; 2°21’08.0”E <span>PARIS · FRANCE</span></p>
      </section>
      <section className="login-panel">
        <div className="login-panel__top">
          <NavBrand compact />
          <ThemeToggle />
        </div>
        <div className="login-form-wrap">
          <span className="login-form__icon"><UserRound size={20} /></span>
          <p className="login-eyebrow login-eyebrow--muted">ESPACE CLIENT</p>
          <h1>Créer votre <em>compte.</em></h1>
          <p className="login-form__intro">Rejoignez Maison Aurelia pour préparer votre prochain séjour.</p>
          <form
            className="login-form"
            id="registration-form"
            onSubmit={handleSubmit}
            aria-busy={isSubmitting}
          >
            <Input
              id="firstName"
              label="Prénom"
              type="text"
              autoComplete="given-name"
              maxLength={100}
              required
              value={firstName}
              error={fieldErrors.firstName}
              onChange={(event) => {
                setFirstName(event.target.value)
                clearFieldError('firstName')
              }}
            />
            <Input
              id="lastName"
              label="Nom"
              type="text"
              autoComplete="family-name"
              maxLength={100}
              required
              value={lastName}
              error={fieldErrors.lastName}
              onChange={(event) => {
                setLastName(event.target.value)
                clearFieldError('lastName')
              }}
            />
            <Input
              id="email"
              label="Adresse e-mail"
              type="email"
              autoComplete="email"
              maxLength={150}
              required
              value={email}
              error={fieldErrors.email}
              onChange={(event) => {
                setEmail(event.target.value)
                clearFieldError('email')
              }}
            />
            <Input
              id="phone"
              label="Téléphone"
              type="tel"
              autoComplete="tel"
              maxLength={30}
              value={phone}
              error={fieldErrors.phone}
              onChange={(event) => {
                setPhone(event.target.value)
                clearFieldError('phone')
              }}
            />
            <Input
              id="country"
              label="Pays (code à 3 lettres)"
              type="text"
              placeholder="Ex. FRA"
              hint="Saisissez le code pays ISO à trois lettres."
              maxLength={3}
              pattern="[A-Za-z]{3}"
              required
              value={country}
              error={fieldErrors.country}
              onChange={(event) => {
                setCountry(event.target.value.toUpperCase())
                clearFieldError('country')
              }}
            />
            <Input
              id="registration-password"
              label="Mot de passe"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={password}
              error={fieldErrors.password}
              onChange={(event) => {
                setPassword(event.target.value)
                clearFieldError('password')
              }}
            />
            <Input
              id="passwordConfirmation"
              label="Confirmer le mot de passe"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={passwordConfirmation}
              error={fieldErrors.passwordConfirmation}
              onChange={(event) => {
                setPasswordConfirmation(event.target.value)
                clearFieldError('passwordConfirmation')
              }}
            />
            {error && <p className="login-error" role="alert">{error}</p>}
            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting
                ? 'Création du compte…'
                : <>Créer mon compte <ArrowRight size={17} /></>}
            </Button>
          </form>
          <p>Déjà un compte ? <Link to="/login">Se connecter</Link></p>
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
