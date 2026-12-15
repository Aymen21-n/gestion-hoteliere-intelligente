import { useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { ApiRequestError } from '@/api'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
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
    setToast(null)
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
    <div className="mx-auto max-w-3xl">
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
          <header className="mb-8 flex items-center gap-5">
            <Avatar
              name={`${fields.firstName} ${fields.lastName}`}
              className="h-16 w-16 shrink-0 text-xl"
            />
            <div className="min-w-0">
              <h2 className="m-0 text-xl font-semibold">
                {[fields.firstName, fields.lastName].filter(Boolean).join(' ') || '—'}
              </h2>
              <p className="ui-page-header__description break-all">{fields.email || '—'}</p>
            </div>
          </header>
          <form
            className="grid grid-cols-1 gap-5 lg:grid-cols-2"
            onSubmit={handleSubmit}
            noValidate
          >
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
                setToast(null)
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
                setToast(null)
              }}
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
                setToast(null)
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
                setToast(null)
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

            <Input
              id="profile-email"
              name="email"
              label="Adresse e-mail"
              type="email"
              autoComplete="email"
              value={fields.email}
              readOnly
              hint="Cette adresse ne peut pas être modifiée."
              wrapperClassName="lg:col-span-2"
            />

            {updateProfile.isError && (
              <p role="alert" className="ui-field__error m-0 lg:col-span-2">
                {getErrorMessage(updateProfile.error)}
              </p>
            )}

            {toast && (
              <p role="status" className="m-0 lg:col-span-2">
                <Badge tone="success">{toast}</Badge>
              </p>
            )}

            <div className="flex justify-end lg:col-span-2">
              <Button type="submit" size="lg" disabled={updateProfile.isPending}>
                {updateProfile.isPending && (
                  <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
                )}
                {updateProfile.isPending ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
