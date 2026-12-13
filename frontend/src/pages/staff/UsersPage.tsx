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
  Input,
  PageHeader,
  Select,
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
          <>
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
          </>
        )
      },
    },
  ]

  return (
    <section>
      <PageHeader
        title="Utilisateurs"
        description="Consultez et gérez les comptes de l’espace hôtelier."
        actions={<Button onClick={openCreateDialog}>Créer un utilisateur</Button>}
      />

      {deleteUser.error && (
        <p role="alert">{getErrorMessage(deleteUser.error)}</p>
      )}

      <Card as="section">
        {usersQuery.isError ? (
          <div role="alert">
            <p>{getErrorMessage(usersQuery.error)}</p>
            <Button
              variant="secondary"
              onClick={() => void usersQuery.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={usersQuery.data ?? []}
            loading={usersQuery.isPending}
            rowKey={(user, index) => user.id ?? user.username ?? index}
            emptyMessage="Aucun utilisateur à afficher."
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
          <form id="user-form" onSubmit={handleSubmit}>
            {!editingUser && (
              <Input
                label="Identifiant"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoFocus
              />
            )}
            <Input
              label="Nom complet"
              name="fullName"
              type="text"
              required
              autoComplete="name"
              defaultValue={editingUser?.fullName ?? ''}
              autoFocus={Boolean(editingUser)}
            />
            {!editingUser && (
              <Input
                label="Mot de passe"
                name="password"
                type="password"
                required
                autoComplete="new-password"
              />
            )}
            {editingUser && (
              <Input
                label="Nouveau mot de passe (facultatif)"
                name="password"
                type="password"
                autoComplete="new-password"
              />
            )}
            <Select
              label="Rôle"
              name="role"
              required
              defaultValue={editingUser?.role ?? 'RECEPTIONIST'}
              disabled={editingUser?.id === currentUser?.id}
            >
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </Select>
            {editingUser && (
              <Select
                label="Statut du compte"
                name="active"
                defaultValue={String(editingUser.active ?? false)}
                disabled={editingUser.id === currentUser?.id}
              >
                <option value="true">Actif</option>
                <option value="false">Inactif</option>
              </Select>
            )}
            {saveError && <p role="alert">{getErrorMessage(saveError)}</p>}
          </form>
        </Dialog>
      )}
    </section>
  )
}
