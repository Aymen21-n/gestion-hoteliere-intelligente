import { useState, type FormEvent } from 'react'
import { ApiRequestError } from '@/api'
import { useAuth } from '@/auth/useAuth'
import type { components } from '@/api/schema'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  PageHeader,
  type DataTableColumn,
} from '@/components/ui'
import {
  useCreateUser,
  useDeleteUser,
  useUpdateUser,
  useUsers,
  type UserCreateRequest,
  type UserUpdateRequest,
} from '@/hooks/useUsers'

type User = components['schemas']['User']
type Role = components['schemas']['Role']

const roles: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'CLIENT']

const roleLabels: Record<Role, string> = {
  ADMIN: 'Administrateur',
  MANAGER: 'Responsable',
  RECEPTIONIST: 'Réceptionniste',
  CLIENT: 'Client',
}

function getErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return error instanceof Error
      ? error.message
      : 'Une erreur est survenue. Veuillez réessayer.'
  }

  const details = [
    error.message,
    ...(error.fieldErrors ?? []).map(
      (fieldError) =>
        [fieldError.field, fieldError.message].filter(Boolean).join(' : '),
    ),
  ]
    .filter(Boolean)
    .join(' — ')

  if (error.status === 400) {
    return `Données invalides (HTTP 400)${details ? ` : ${details}` : '.'}`
  }
  if (error.status === 409) {
    return `Conflit (HTTP 409) : ${details || 'Cet identifiant est déjà utilisé.'}`
  }
  return error.status
    ? `La demande a échoué (HTTP ${error.status})${details ? ` : ${details}` : '.'}`
    : details || 'Une erreur est survenue. Veuillez réessayer.'
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const usersQuery = useUsers()
  const createUser = useCreateUser()
  const updateUser = useUpdateUser()
  const deleteUser = useDeleteUser()
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const isSaving = createUser.isPending || updateUser.isPending
  const saveError = createUser.error ?? updateUser.error

  function openCreateDialog() {
    setEditingUser(null)
    createUser.reset()
    updateUser.reset()
    setIsDialogOpen(true)
  }

  function openEditDialog(user: User) {
    setEditingUser(user)
    createUser.reset()
    updateUser.reset()
    setIsDialogOpen(true)
  }

  function closeDialog() {
    if (isSaving) return
    setIsDialogOpen(false)
    setEditingUser(null)
    createUser.reset()
    updateUser.reset()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const fullName = String(formData.get('fullName') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    const username = String(formData.get('username') ?? '').trim()
    const isCurrentUser =
      editingUser?.id !== undefined && editingUser.id === currentUser?.id
    const fullNameInput = form.querySelector<HTMLInputElement>(
      '[name="fullName"]',
    )
    const usernameInput = form.querySelector<HTMLInputElement>(
      '[name="username"]',
    )
    const roleSelect = form.querySelector<HTMLSelectElement>('[name="role"]')
    const selectedRole = roles.find(
      (role) => role === String(formData.get('role')),
    )
    const role = isCurrentUser
      ? editingUser?.role ?? 'ADMIN'
      : selectedRole

    fullNameInput?.setCustomValidity(
      fullName ? '' : 'Le nom complet est obligatoire.',
    )
    usernameInput?.setCustomValidity(
      username ? '' : 'L’identifiant est obligatoire.',
    )
    roleSelect?.setCustomValidity(
      isCurrentUser || selectedRole ? '' : 'Sélectionnez un rôle valide.',
    )
    if (
      !fullName ||
      (!editingUser && !username) ||
      !role
    ) {
      form.reportValidity()
      return
    }

    if (editingUser?.id !== undefined) {
      const userData: UserUpdateRequest = {
        fullName,
        role,
        active: isCurrentUser
          ? editingUser.active ?? false
          : formData.get('active') === 'true',
      }
      if (password) userData.password = password

      updateUser.mutate(
        { id: editingUser.id, userData },
        { onSuccess: closeDialog },
      )
      return
    }

    const userData: UserCreateRequest = {
      username,
      password,
      fullName,
      role,
    }
    createUser.mutate(userData, { onSuccess: closeDialog })
  }

  function handleDelete(user: User) {
    if (
      user.id === undefined ||
      user.id === currentUser?.id ||
      !window.confirm(`Supprimer le compte de ${user.fullName ?? user.username} ?`)
    ) {
      return
    }

    deleteUser.mutate(user.id)
  }

  const columns: DataTableColumn<User>[] = [
    {
      key: 'fullName',
      header: 'Nom complet',
      sortable: true,
    },
    { key: 'username', header: 'Identifiant', sortable: true },
    {
      key: 'role',
      header: 'Rôle',
      render: (_value, user) => (
        <Badge tone={user.role === 'ADMIN' ? 'info' : 'neutral'}>
          {user.role ? roleLabels[user.role] : 'Non renseigné'}
        </Badge>
      ),
    },
    {
      key: 'active',
      header: 'Statut',
      render: (_value, user) => (
        <Badge tone={user.active ? 'success' : 'warning'}>
          {user.active ? 'Actif' : 'Inactif'}
        </Badge>
      ),
    },
    {
      key: 'id',
      header: 'Actions',
      render: (_value, user) => {
        const isCurrentUser = user.id === currentUser?.id
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openEditDialog(user)}
              disabled={user.id === undefined}
              aria-label={`Modifier ${user.fullName ?? user.username ?? 'cet utilisateur'}`}
            >
              Modifier
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleDelete(user)}
              disabled={user.id === undefined || isCurrentUser || deleteUser.isPending}
              aria-label={`Supprimer ${user.fullName ?? user.username ?? 'cet utilisateur'}`}
            >
              Supprimer
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <section className="space-y-4">
      <PageHeader
        title="Utilisateurs"
        description="Consultez et gérez les comptes de l’espace hôtelier."
        actions={<Button onClick={openCreateDialog}>Créer un utilisateur</Button>}
      />

      {deleteUser.error && (
        <p role="alert">{getErrorMessage(deleteUser.error)}</p>
      )}

      <Card as="section" padding="sm">
        {usersQuery.isError ? (
          <div role="alert">
            <EmptyState
              title="Utilisateurs indisponibles"
              description={getErrorMessage(usersQuery.error)}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void usersQuery.refetch()}
                >
                  Réessayer
                </Button>
              }
            />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={usersQuery.data ?? []}
            loading={usersQuery.isPending}
            rowKey={(user, index) => user.id ?? user.username ?? index}
            emptyMessage="Aucun utilisateur à afficher."
            emptyState={
              <EmptyState
                title="Aucun utilisateur"
                description="Les comptes de l’espace hôtelier apparaîtront ici."
                action={
                  <Button onClick={openCreateDialog}>Créer un utilisateur</Button>
                }
              />
            }
            caption="Liste des utilisateurs"
          />
        )}
      </Card>

      {isDialogOpen && (
        <Dialog
          open={isDialogOpen}
          onClose={closeDialog}
          title={editingUser ? 'Modifier un utilisateur' : 'Créer un utilisateur'}
          description="Renseignez les informations du compte."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={closeDialog}
                disabled={isSaving}
              >
                Annuler
              </Button>
              <Button type="submit" form="user-form" disabled={isSaving}>
                {isSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          }
        >
          <form id="user-form" className="grid grid-cols-1 gap-4 lg:grid-cols-2" onSubmit={handleSubmit}>
            {!editingUser && (
              <Field label="Identifiant" id="username">
                <input id="username" className="ui-input h-10" name="username" type="text" required autoComplete="username" autoFocus />
              </Field>
            )}
            <Field label="Nom complet" id="fullName">
              <input id="fullName" className="ui-input h-10" name="fullName" type="text" required autoComplete="name" defaultValue={editingUser?.fullName ?? ''} autoFocus={Boolean(editingUser)} />
            </Field>
            {!editingUser && (
              <Field label="Mot de passe" id="password">
                <input id="password" className="ui-input h-10" name="password" type="password" required autoComplete="new-password" />
              </Field>
            )}
            {editingUser && (
              <Field label="Nouveau mot de passe (facultatif)" id="password">
                <input id="password" className="ui-input h-10" name="password" type="password" autoComplete="new-password" />
              </Field>
            )}
            <Field label="Rôle" id="role">
              <select id="role" className="ui-select h-10" name="role" required defaultValue={editingUser?.role ?? 'RECEPTIONIST'} disabled={editingUser?.id === currentUser?.id}>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
              </select>
            </Field>
            {editingUser && (
              <Field label="Statut du compte" id="active">
                <select id="active" className="ui-select h-10" name="active" defaultValue={String(editingUser.active ?? false)} disabled={editingUser.id === currentUser?.id}>
                <option value="true">Actif</option>
                <option value="false">Inactif</option>
                </select>
              </Field>
            )}
            {saveError && <p className="lg:col-span-2" role="alert">{getErrorMessage(saveError)}</p>}
          </form>
        </Dialog>
      )}
    </section>
  )
}
