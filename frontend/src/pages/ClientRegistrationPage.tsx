import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { ApiRequestError } from '@/api'
import type { components } from '@/api/schema'
import { Button, Input, ThemeToggle } from '@/components/ui'
import { countryOptions } from '@/constants/countries'
import './ClientRegistrationPage.css'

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
  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false)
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

  function updatePasswordConfirmationError(nextPassword: string, nextConfirmation: string) {
    setFieldErrors((current) => {
      if (nextConfirmation && nextPassword !== nextConfirmation) {
        return {
          ...current,
          passwordConfirmation: 'Les mots de passe ne correspondent pas',
        }
      }

      if (!current.passwordConfirmation) return current
      const next = { ...current }
      delete next.passwordConfirmation
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    if (password !== passwordConfirmation) {
      setFieldErrors({ passwordConfirmation: 'Les mots de passe ne correspondent pas' })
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
      <section className="login-visual" aria-label="Hotelia">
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
          <p className="login-eyebrow login-eyebrow--muted">ESPACE CLIENT</p>
          <h1 className="registration-title">Créer votre <em>compte.</em></h1>
          <p className="login-form__intro">Rejoignez Hotelia pour préparer votre prochain séjour.</p>
          <form
            className="login-form"
            id="registration-form"
            onSubmit={handleSubmit}
            aria-busy={isSubmitting}
          >
            <div className="registration-name-row">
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
            </div>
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
              placeholder="Ex. +212 6 12 34 56 78"
              maxLength={30}
              value={phone}
              error={fieldErrors.phone}
              onChange={(event) => {
                setPhone(event.target.value)
                clearFieldError('phone')
              }}
            />
            <div className="ui-field">
              <label htmlFor="country">Pays</label>
              <select
                id="country"
                className="ui-input"
                required
                value={country}
                aria-invalid={Boolean(fieldErrors.country) || undefined}
                aria-describedby={fieldErrors.country ? 'country-error' : undefined}
                onChange={(event) => {
                  setCountry(event.target.value)
                  clearFieldError('country')
                }}
              >
                <option value="" disabled>Sélectionnez votre pays</option>
                {countryOptions.map(({ code, name }) => (
                  <option key={code} value={code}>{name}</option>
                ))}
              </select>
              {fieldErrors.country && (
                <span className="ui-field__error" id="country-error">{fieldErrors.country}</span>
              )}
            </div>
            <Input
              id="registration-password"
              label="Mot de passe"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={password}
              hint="8 caractères minimum."
              error={fieldErrors.password}
              endAdornment={
                <Button
                  variant="ghost"
                  size="sm"
                  className="registration-password-toggle"
                  aria-label="Afficher / Masquer le mot de passe"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((shown) => !shown)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </Button>
              }
              onChange={(event) => {
                setPassword(event.target.value)
                clearFieldError('password')
                updatePasswordConfirmationError(event.target.value, passwordConfirmation)
              }}
            />
            <Input
              id="passwordConfirmation"
              label="Confirmer le mot de passe"
              type={showPasswordConfirmation ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={passwordConfirmation}
              error={fieldErrors.passwordConfirmation}
              endAdornment={
                <Button
                  variant="ghost"
                  size="sm"
                  className="registration-password-toggle"
                  aria-label="Afficher / Masquer le mot de passe"
                  aria-pressed={showPasswordConfirmation}
                  onClick={() => setShowPasswordConfirmation((shown) => !shown)}
                >
                  {showPasswordConfirmation ? <EyeOff size={18} /> : <Eye size={18} />}
                </Button>
              }
              onChange={(event) => {
                setPasswordConfirmation(event.target.value)
                setError(null)
                updatePasswordConfirmationError(password, event.target.value)
              }}
            />
            {error && <p className="login-error" role="alert">{error}</p>}
            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting
                ? 'Création du compte…'
                : <>Créer mon compte <ArrowRight size={17} /></>}
            </Button>
          </form>
          <p className="registration-login-link">
            <small>Déjà un compte ? <Link to="/login">Se connecter</Link></small>
          </p>
        </div>
        <footer className="login-panel__footer">
          <span>© Hotelia</span>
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
      <span className="brand-name">Hotelia<small>HOSPITALITÉ &amp; SÉRÉNITÉ</small></span>
    </div>
  )
}
