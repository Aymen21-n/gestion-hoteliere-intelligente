import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/useAuth'
import type { components } from '@/api/schema'
import {
  Button,
  Card,
  DataTable,
  Dialog,
  Input,
  PageHeader,
  Select,
  type DataTableColumn,
} from '@/components/ui'
import { countryOptions, getCountryName } from '@/constants/countries'
import {
  canAccessStaffPage,
  hasMinimumStaffRole,
} from '@/auth/staffAccess'
import {
  CLIENTS_PAGE_SIZE,
  useClients,
  useCreateClient,
  useDeleteClient,
  useUpdateClient,
  type ClientRequest,
} from '@/hooks/useClients'

type Client = components['schemas']['Client']

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

export default function ClientsPage() {
  const { role } = useAuth()
  const canEditClients = canAccessStaffPage('clients', role)
  const canDeleteClients = hasMinimumStaffRole(role, 'MANAGER')
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const clientsQuery = useClients(page, search.trim())
  const createClient = useCreateClient()
  const updateClient = useUpdateClient()
  const deleteClient = useDeleteClient()
  const saveError = createClient.error ?? updateClient.error

  function openCreateDialog() {
    setEditingClient(null)
    createClient.reset()
    updateClient.reset()
    setIsDialogOpen(true)
  }

  function openEditDialog(clientData: Client) {
    setEditingClient(clientData)
    createClient.reset()
    updateClient.reset()
    setIsDialogOpen(true)
  }

  function closeDialog() {
    if (isSaving) return
    setIsDialogOpen(false)
    setEditingClient(null)
    createClient.reset()
    updateClient.reset()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const firstNameInput = form.querySelector<HTMLInputElement>('[name="firstName"]')
    const lastNameInput = form.querySelector<HTMLInputElement>('[name="lastName"]')
    const firstName = String(formData.get('firstName') ?? '').trim()
    const lastName = String(formData.get('lastName') ?? '').trim()

    firstNameInput?.setCustomValidity(
      firstName ? '' : 'Le prénom est obligatoire.',
    )
    lastNameInput?.setCustomValidity(
      lastName ? '' : 'Le nom est obligatoire.',
    )
    if (!firstName || !lastName) {
      form.reportValidity()
      return
    }

    const clientData: ClientRequest = { firstName, lastName }
    const email = String(formData.get('email') ?? '').trim()
    const phone = String(formData.get('phone') ?? '').trim()
    const country = String(formData.get('country') ?? '').trim().toUpperCase()
    if (email) clientData.email = email
    if (phone) clientData.phone = phone
    if (country) clientData.country = country

    if (editingClient?.id !== undefined) {
      updateClient.mutate(
        { id: editingClient.id, clientData },
        { onSuccess: closeDialog },
      )
    } else {
      createClient.mutate(clientData, { onSuccess: closeDialog })
    }
  }

  function handleDelete(clientData: Client) {
    if (
      clientData.id === undefined ||
      !window.confirm(
        `Supprimer le client ${clientData.firstName} ${clientData.lastName} ?`,
      )
    ) {
      return
    }

    deleteClient.mutate(clientData.id)
  }

  const clients = clientsQuery.data?.content ?? []
  const totalPages = clientsQuery.data?.totalPages ?? 0
  const isSaving = createClient.isPending || updateClient.isPending
  const columns: DataTableColumn<Client>[] = [
    {
      key: 'firstName',
      header: 'Nom',
      sortable: true,
      sortValue: (clientData) =>
        `${clientData.lastName} ${clientData.firstName}`,
      render: (_value, clientData) =>
        `${clientData.firstName} ${clientData.lastName}`,
    },
    { key: 'email', header: 'E-mail', sortable: true },
    { key: 'phone', header: 'Téléphone' },
    {
      key: 'country',
      header: 'Pays',
      render: (_value, clientData) =>
        clientData.country ? getCountryName(clientData.country) : '—',
    },
    {
      key: 'id',
      header: 'Actions',
      render: (_value, clientData) => (
        <>
          {canEditClients && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openEditDialog(clientData)}
              disabled={clientData.id === undefined}
              aria-label={`Modifier ${clientData.firstName} ${clientData.lastName}`}
            >
              Modifier
            </Button>
          )}
          {canDeleteClients && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleDelete(clientData)}
              disabled={clientData.id === undefined || deleteClient.isPending}
              aria-label={`Supprimer ${clientData.firstName} ${clientData.lastName}`}
            >
              Supprimer
            </Button>
          )}
        </>
      ),
    },
  ]

  useEffect(() => {
    if (clientsQuery.data && page >= totalPages) {
      setPage(Math.max(0, totalPages - 1))
    }
  }, [clientsQuery.data, page, totalPages])

  return (
    <section>
      <PageHeader
        title="Clients"
        description="Consultez et gérez les clients de l’établissement."
        actions={
          canEditClients && (
            <Button onClick={openCreateDialog}>Créer un client</Button>
          )
        }
      />

      {deleteClient.error && (
        <p role="alert">{getErrorMessage(deleteClient.error)}</p>
      )}

      <Card as="section">
        <Input
          label="Rechercher un client"
          type="search"
          value={search}
          placeholder="Nom ou e-mail"
          onChange={(event) => {
            setSearch(event.currentTarget.value)
            setPage(0)
          }}
        />

        {clientsQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(clientsQuery.error)}</p>
            <Button
              variant="secondary"
              onClick={() => void clientsQuery.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={clients}
            loading={clientsQuery.isPending}
            pageSize={CLIENTS_PAGE_SIZE}
            rowKey={(clientData, index) =>
              clientData.id ?? `${clientData.email ?? 'client'}-${index}`
            }
            emptyMessage={
              search.trim()
                ? 'Aucun client ne correspond à cette recherche.'
                : 'Aucun client à afficher.'
            }
            caption="Liste des clients"
          />
        )}

        {!clientsQuery.isPending &&
          !clientsQuery.isError &&
          totalPages > 1 && (
            <nav aria-label="Pagination des clients">
              <Button
                variant="secondary"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={page === 0}
              >
                Précédent
              </Button>
              <span>
                Page {page + 1} sur {totalPages}
              </span>
              <Button
                variant="secondary"
                onClick={() =>
                  setPage((current) => Math.min(totalPages - 1, current + 1))
                }
                disabled={page + 1 >= totalPages}
              >
                Suivant
              </Button>
            </nav>
          )}
      </Card>

      {isDialogOpen && canEditClients && (
        <Dialog
          open={isDialogOpen}
          onClose={closeDialog}
          title={editingClient ? 'Modifier un client' : 'Créer un client'}
          description="Les champs prénom et nom sont obligatoires."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={closeDialog}
                disabled={isSaving}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                form="client-form"
                disabled={isSaving}
              >
                {isSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          }
        >
          <form id="client-form" onSubmit={handleSubmit}>
            <Input
              label="Prénom"
              name="firstName"
              type="text"
              required
              autoComplete="given-name"
              defaultValue={editingClient?.firstName ?? ''}
              autoFocus
              onInput={(event) => event.currentTarget.setCustomValidity('')}
            />
            <Input
              label="Nom"
              name="lastName"
              type="text"
              required
              autoComplete="family-name"
              defaultValue={editingClient?.lastName ?? ''}
              onInput={(event) => event.currentTarget.setCustomValidity('')}
            />
            <Input
              label="E-mail"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={editingClient?.email ?? ''}
            />
            <Input
              label="Téléphone"
              name="phone"
              type="tel"
              autoComplete="tel"
              defaultValue={editingClient?.phone ?? ''}
            />
            <Select
              label="Pays"
              name="country"
              defaultValue={editingClient?.country ?? ''}
            >
              <option value="">Sélectionnez un pays</option>
              {editingClient?.country &&
                !countryOptions.some(({ code }) => code === editingClient.country) && (
                  <option value={editingClient.country}>
                    {getCountryName(editingClient.country)}
                  </option>
                )}
              {countryOptions.map(({ code, name }) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </Select>
            {saveError && (
              <p role="alert">{getErrorMessage(saveError)}</p>
            )}
          </form>
        </Dialog>
      )}
    </section>
  )
}
