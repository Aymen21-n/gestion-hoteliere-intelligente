import { useEffect, useState, type FormEvent } from 'react'
import { ApiRequestError } from '@/api'
import {
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  Toast,
} from '@/components/ui'
import { countryOptions, getCountryName } from '@/constants/countries'
import {
  useMyProfile,
  useUpdateMyProfile,
} from '@/hooks/useClientProfile'

type ProfileFields = {
  firstName: string
  lastName: string
  email: string
  phone: string
  country: string
}

type ProfileErrors = Partial<Record<'firstName' | 'lastName' | 'phone' | 'country', string>>

function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.status === 404) return 'Votre profil est introuvable.'
    if (error.status === 400) return 'Les informations saisies sont invalides.'
    return error.status > 0
      ? `Le serveur a refusé la demande (${error.status}).`
      : 'La communication avec le serveur a échoué.'
  }
  return error instanceof Error
    ? error.message
    : 'Une erreur inattendue est survenue.'
}

export default function ProfilePage() {
  const profileQuery = useMyProfile()
  const updateProfile = useUpdateMyProfile()
  const [fields, setFields] = useState<ProfileFields>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: '',
  })
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!profileQuery.data) return
    setFields({
      firstName: profileQuery.data.firstName ?? '',
      lastName: profileQuery.data.lastName ?? '',
      email: profileQuery.data.email ?? '',
      phone: profileQuery.data.phone ?? '',
      country: profileQuery.data.country ?? '',
    })
  }, [profileQuery.data])

  function validate(nextFields: ProfileFields) {
    const nextErrors: ProfileErrors = {}
    if (!nextFields.firstName.trim()) {
      nextErrors.firstName = 'Saisissez votre prénom.'
    }
    if (!nextFields.lastName.trim()) {
      nextErrors.lastName = 'Saisissez votre nom.'
    }
    if (!nextFields.phone.trim()) {
      nextErrors.phone = 'Saisissez votre téléphone.'
    } else if (!/^\+?[0-9][0-9\s().-]{6,19}$/.test(nextFields.phone.trim())) {
      nextErrors.phone = 'Saisissez un numéro de téléphone valide.'
    }
    if (!nextFields.country.trim()) {
      nextErrors.country = 'Saisissez votre pays.'
    }
    return nextErrors
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validate(fields)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    updateProfile.mutate(
      {
        firstName: fields.firstName.trim(),
        lastName: fields.lastName.trim(),
        phone: fields.phone.trim(),
        country: fields.country.trim(),
      },
      {
        onSuccess: (updatedProfile) => {
          setFields({
            firstName: updatedProfile.firstName ?? fields.firstName.trim(),
            lastName: updatedProfile.lastName ?? fields.lastName.trim(),
            email: updatedProfile.email ?? fields.email,
            phone: updatedProfile.phone ?? fields.phone.trim(),
            country: updatedProfile.country ?? fields.country.trim(),
          })
          setToast('Votre profil a été enregistré.')
        },
      },
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="ESPACE CLIENT"
        title="Profil"
        description="Consultez et mettez à jour vos informations personnelles."
      />

      {profileQuery.isPending && (
        <Card padding="lg" aria-busy="true">
          <p role="status">Chargement de votre profil…</p>
        </Card>
      )}

      {profileQuery.isError && (
        <Card padding="lg">
          <p role="alert">{getErrorMessage(profileQuery.error)}</p>
        </Card>
      )}

      {profileQuery.isSuccess && (
        <Card padding="lg">
          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <Input
              id="profile-first-name"
              name="firstName"
              label="Prénom"
              autoComplete="given-name"
              required
              value={fields.firstName}
              error={errors.firstName}
              onChange={(event) => {
                setFields((current) => ({ ...current, firstName: event.target.value }))
                setErrors((current) => ({ ...current, firstName: undefined }))
              }}
            />
            <Input
              id="profile-last-name"
              name="lastName"
              label="Nom"
              autoComplete="family-name"
              required
              value={fields.lastName}
              error={errors.lastName}
              onChange={(event) => {
                setFields((current) => ({ ...current, lastName: event.target.value }))
                setErrors((current) => ({ ...current, lastName: undefined }))
              }}
            />
            <Input
              id="profile-email"
              name="email"
              label="Adresse e-mail"
              type="email"
              autoComplete="email"
              value={fields.email}
              readOnly
              hint="Cette adresse ne peut pas être modifiée."
            />
            <Input
              id="profile-phone"
              name="phone"
              label="Téléphone"
              type="tel"
              autoComplete="tel"
              required
              value={fields.phone}
              error={errors.phone}
              onChange={(event) => {
                setFields((current) => ({ ...current, phone: event.target.value }))
                setErrors((current) => ({ ...current, phone: undefined }))
              }}
            />
            <Select
              id="profile-country"
              name="country"
              label="Pays"
              required
              value={fields.country}
              error={errors.country}
              onChange={(event) => {
                setFields((current) => ({ ...current, country: event.target.value }))
                setErrors((current) => ({ ...current, country: undefined }))
              }}
            >
              <option value="" disabled>Sélectionnez votre pays</option>
              {fields.country &&
                !countryOptions.some(({ code }) => code === fields.country) && (
                  <option value={fields.country}>
                    {getCountryName(fields.country)}
                  </option>
                )}
              {countryOptions.map(({ code, name }) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </Select>

            {updateProfile.isError && (
              <p role="alert" className="ui-field__error">
                {getErrorMessage(updateProfile.error)}
              </p>
            )}

            <Button type="submit" size="lg" fullWidth disabled={updateProfile.isPending}>
              {updateProfile.isPending ? 'Enregistrement…' : 'Enregistrer les modifications'}
            </Button>
          </form>
        </Card>
      )}

      {toast && (
        <Toast
          message={toast}
          tone="success"
          onClose={() => setToast(null)}
        />
      )}
    </>
  )
}
