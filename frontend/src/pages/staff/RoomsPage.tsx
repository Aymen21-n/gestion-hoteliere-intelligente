import { useEffect, useState, type FormEvent } from 'react'
import { hasMinimumStaffRole } from '@/auth/staffAccess'
import { useAuth } from '@/auth/useAuth'
import type { components } from '@/api/schema'
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  PageHeader,
  Select,
  Toast,
  type DataTableColumn,
} from '@/components/ui'
import {
  useCreateRoom,
  useCreateRoomType,
  useDeleteRoom,
  useDeleteRoomType,
  useRooms,
  useRoomTypes,
  useUpdateRoom,
  useUpdateRoomType,
  type RoomRequest,
  type RoomTypeRequest,
} from '@/hooks/useRooms'

type Room = components['schemas']['Room']
type RoomType = components['schemas']['RoomType']

const roomStatuses: NonNullable<RoomRequest['status']>[] = [
  'AVAILABLE',
  'OUT_OF_SERVICE',
]

function isRoomStatus(
  value: FormDataEntryValue | null,
): value is NonNullable<RoomRequest['status']> {
  return typeof value === 'string' && roomStatuses.some((status) => status === value)
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Une erreur est survenue. Veuillez réessayer.'
}

export default function RoomsPage() {
  const { role } = useAuth()
  const canManageRooms = hasMinimumStaffRole(role, 'MANAGER')
  const [page, setPage] = useState(0)
  const [editingRoom, setEditingRoom] = useState<Room | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null)
  const [isRoomTypeDialogOpen, setIsRoomTypeDialogOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const roomsQuery = useRooms(page)
  const roomTypesQuery = useRoomTypes(canManageRooms)
  const createRoom = useCreateRoom()
  const updateRoom = useUpdateRoom()
  const deleteRoom = useDeleteRoom()
  const createRoomType = useCreateRoomType()
  const updateRoomType = useUpdateRoomType()
  const deleteRoomType = useDeleteRoomType()
  const saveError = createRoom.error ?? updateRoom.error
  const roomTypeSaveError = createRoomType.error ?? updateRoomType.error
  const currentError =
    roomsQuery.error ??
    deleteRoom.error ??
    saveError ??
    roomTypesQuery.error ??
    deleteRoomType.error ??
    roomTypeSaveError

  function openCreateDialog() {
    setEditingRoom(null)
    createRoom.reset()
    updateRoom.reset()
    setIsDialogOpen(true)
  }

  function openRoomTypeDialog() {
    setEditingRoomType(null)
    createRoomType.reset()
    updateRoomType.reset()
    setIsRoomTypeDialogOpen(true)
  }

  function closeRoomTypeDialog() {
    if (isRoomTypeSaving) return
    setIsRoomTypeDialogOpen(false)
    setEditingRoomType(null)
    createRoomType.reset()
    updateRoomType.reset()
  }

  function handleRoomTypeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const roomType: RoomTypeRequest = {
      code: String(formData.get('code') ?? '').trim(),
      name: String(formData.get('name') ?? '').trim(),
      maxGuests: Number(formData.get('maxGuests')),
      baseRate: Number(formData.get('baseRate')),
    }

    if (
      !roomType.code ||
      !roomType.name ||
      !Number.isInteger(roomType.maxGuests) ||
      roomType.maxGuests < 1 ||
      !Number.isFinite(roomType.baseRate) ||
      roomType.baseRate < 0
    ) {
      return
    }

    if (editingRoomType?.id !== undefined) {
      updateRoomType.mutate(
        { id: editingRoomType.id, roomType },
        { onSuccess: () => setEditingRoomType(null) },
      )
    } else {
      createRoomType.mutate(
        roomType,
        {
          onSuccess: () => {
            const form = document.getElementById('room-type-form')
            if (form instanceof HTMLFormElement) form.reset()
          },
        },
      )
    }
  }

  function handleDeleteRoomType(roomType: RoomType) {
    if (
      roomType.id === undefined ||
      !window.confirm(`Supprimer le type de chambre ${roomType.name} ?`)
    ) {
      return
    }

    deleteRoomType.mutate(roomType.id)
  }

  function openEditDialog(room: Room) {
    setEditingRoom(room)
    createRoom.reset()
    updateRoom.reset()
    setIsDialogOpen(true)
  }

  function closeDialog(force = false) {
    if (isSaving && !force) return
    setIsDialogOpen(false)
    setEditingRoom(null)
    createRoom.reset()
    updateRoom.reset()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const floorValue = String(formData.get('floor') ?? '')
    const statusValue = formData.get('status')
    if (!isRoomStatus(statusValue)) {
      const statusSelect =
        event.currentTarget.querySelector<HTMLSelectElement>('[name="status"]')
      statusSelect?.setCustomValidity('Sélectionnez un statut valide.')
      statusSelect?.reportValidity()
      return
    }

    const room: RoomRequest = {
      number: String(formData.get('number') ?? '').trim(),
      roomTypeId: Number(formData.get('roomTypeId')),
      status: statusValue,
    }

    if (!room.number) {
      const numberInput =
        event.currentTarget.querySelector<HTMLInputElement>('[name="number"]')
      numberInput?.setCustomValidity('Le numéro est obligatoire.')
      numberInput?.reportValidity()
      return
    }

    if (floorValue !== '') {
      room.floor = Number(floorValue)
    }

    if (editingRoom?.id !== undefined) {
      updateRoom.mutate(
        { id: editingRoom.id, room },
        { onSuccess: () => closeDialog(true) },
      )
    } else {
      createRoom.mutate(room, { onSuccess: () => closeDialog(true) })
    }
  }

  function handleDelete(room: Room) {
    if (
      room.id === undefined ||
      !window.confirm(`Supprimer la chambre ${room.number} ?`)
    ) {
      return
    }

    deleteRoom.mutate(room.id)
  }

  const rooms = roomsQuery.data?.content ?? []
  const roomRows = rooms.map((room) => ({ ...room, actions: null }))
  const roomTypeRows = (roomTypesQuery.data ?? []).map((roomType) => ({
    ...roomType,
    actions: null,
  }))
  const totalPages = roomsQuery.data?.totalPages ?? 0
  const isSaving = createRoom.isPending || updateRoom.isPending
  const isRoomTypeSaving =
    createRoomType.isPending || updateRoomType.isPending
  const actionColumn: DataTableColumn<(typeof roomRows)[number]> = {
    key: 'actions',
    header: 'Actions',
    render: (_value, room) => (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openEditDialog(room)}
          disabled={room.id === undefined}
          aria-label={`Modifier la chambre ${room.number}`}
        >
          Modifier
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={() => handleDelete(room)}
          disabled={room.id === undefined || deleteRoom.isPending}
          aria-label={`Supprimer la chambre ${room.number}`}
        >
          Supprimer
        </Button>
      </>
    ),
  }
  const columns: DataTableColumn<(typeof roomRows)[number]>[] = [
    { key: 'id', header: 'ID', sortable: true },
    { key: 'number', header: 'Numéro', sortable: true },
    { key: 'floor', header: 'Étage', sortable: true },
    {
      key: 'roomType',
      header: 'Type de chambre',
      render: (_value, room) => room.roomType?.name ?? '—',
    },
    { key: 'roomTypeId', header: 'ID du type', sortable: true },
    {
      key: 'status',
      header: 'Statut',
      render: (_value, room) => (
        <Badge
          tone={room.status === 'OUT_OF_SERVICE' ? 'danger' : 'success'}
        >
          {room.status === 'OUT_OF_SERVICE' ? 'Hors service' : 'Disponible'}
        </Badge>
      ),
    },
    ...(canManageRooms
      ? [actionColumn]
      : []),
  ]
  const roomTypeActionColumn: DataTableColumn<(typeof roomTypeRows)[number]> = {
    key: 'actions',
    header: 'Actions',
    render: (_value, roomType) => (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setEditingRoomType(roomType)
            createRoomType.reset()
            updateRoomType.reset()
          }}
          disabled={roomType.id === undefined}
          aria-label={`Modifier le type ${roomType.name}`}
        >
          Modifier
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={() => handleDeleteRoomType(roomType)}
          disabled={roomType.id === undefined || deleteRoomType.isPending}
          aria-label={`Supprimer le type ${roomType.name}`}
        >
          Supprimer
        </Button>
      </>
    ),
  }
  const roomTypeColumns: DataTableColumn<(typeof roomTypeRows)[number]>[] = [
    { key: 'code', header: 'Code', sortable: true },
    { key: 'name', header: 'Nom', sortable: true },
    { key: 'maxGuests', header: 'Capacité', sortable: true },
    { key: 'baseRate', header: 'Tarif de base', sortable: true },
    roomTypeActionColumn,
  ]

  useEffect(() => {
    if (roomsQuery.data && page >= totalPages) {
      setPage(Math.max(0, totalPages - 1))
    }
  }, [page, roomsQuery.data, totalPages])

  useEffect(() => {
    setToastMessage(currentError ? getErrorMessage(currentError) : null)
  }, [currentError])

  return (
    <section>
      <PageHeader
        title="Chambres"
        description="Consultez et gérez les chambres de l’établissement."
        actions={
          canManageRooms && (
            <>
              <Button onClick={openCreateDialog}>Créer une chambre</Button>
              <Button variant="secondary" onClick={openRoomTypeDialog}>
                Gérer les types de chambre
              </Button>
            </>
          )
        }
      />

      {toastMessage && (
        <Toast
          message={toastMessage}
          tone="danger"
          duration={0}
          onClose={() => setToastMessage(null)}
        />
      )}

      {roomsQuery.isError ? (
        <Button
          variant="secondary"
          onClick={() => void roomsQuery.refetch()}
        >
          Réessayer
        </Button>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={roomRows}
            loading={roomsQuery.isPending}
            pageSize={100}
            rowKey={(room, index) =>
              room.id ?? `${room.number}-${index}`
            }
            emptyMessage="Aucune chambre à afficher."
            caption="Liste des chambres"
          />

          {!roomsQuery.isPending && totalPages > 1 && (
            <nav aria-label="Pagination des chambres">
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
        </>
      )}

      {isDialogOpen && canManageRooms && (
        <Dialog
          open={isDialogOpen}
          onClose={closeDialog}
          title={editingRoom ? 'Modifier une chambre' : 'Créer une chambre'}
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
                form="room-form"
                disabled={isSaving}
              >
                {isSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          }
        >
          <form id="room-form" onSubmit={handleSubmit}>
            <Input
              label="Numéro"
              name="number"
              type="text"
              required
              defaultValue={editingRoom?.number ?? ''}
              autoFocus
              onInput={(event) => event.currentTarget.setCustomValidity('')}
            />
            <Input
              label="Étage"
              name="floor"
              type="number"
              step="1"
              defaultValue={editingRoom?.floor ?? ''}
            />
            <Input
              label="ID du type de chambre"
              name="roomTypeId"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={editingRoom?.roomTypeId ?? ''}
            />
            <Select
              label="Statut"
              name="status"
              defaultValue={editingRoom?.status ?? 'AVAILABLE'}
              onChange={(event) => event.currentTarget.setCustomValidity('')}
            >
              {roomStatuses.map((status) => (
                <option key={status} value={status}>
                  {status === 'AVAILABLE' ? 'Disponible' : 'Hors service'}
                </option>
              ))}
            </Select>
          </form>
        </Dialog>
      )}

      {isRoomTypeDialogOpen && canManageRooms && (
        <Dialog
          open={isRoomTypeDialogOpen}
          onClose={closeRoomTypeDialog}
          title="Types de chambre"
          description="Créez, modifiez ou supprimez les types de chambre."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={closeRoomTypeDialog}
                disabled={isRoomTypeSaving}
              >
                Fermer
              </Button>
              <Button
                type="submit"
                form="room-type-form"
                disabled={isRoomTypeSaving}
              >
                {isRoomTypeSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          }
        >
          <Button
            variant="secondary"
            onClick={() => {
              setEditingRoomType(null)
              createRoomType.reset()
              updateRoomType.reset()
            }}
          >
            Nouveau type de chambre
          </Button>
          {roomTypesQuery.isError ? (
            <Button
              variant="secondary"
              onClick={() => void roomTypesQuery.refetch()}
            >
              Réessayer
            </Button>
          ) : (
            <DataTable
              columns={roomTypeColumns}
              data={roomTypeRows}
              loading={roomTypesQuery.isPending}
              pageSize={100}
              rowKey={(roomType, index) =>
                roomType.id ?? `${roomType.code}-${index}`
              }
              emptyMessage="Aucun type de chambre à afficher."
              caption="Liste des types de chambre"
            />
          )}
          <form
            key={editingRoomType?.id ?? 'new'}
            id="room-type-form"
            onSubmit={handleRoomTypeSubmit}
          >
            <Input
              label="Code"
              name="code"
              type="text"
              required
              defaultValue={editingRoomType?.code ?? ''}
              autoFocus
            />
            <Input
              label="Nom"
              name="name"
              type="text"
              required
              defaultValue={editingRoomType?.name ?? ''}
            />
            <Input
              label="Nombre maximal de clients"
              name="maxGuests"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={editingRoomType?.maxGuests ?? ''}
            />
            <Input
              label="Tarif de base par nuit"
              name="baseRate"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={editingRoomType?.baseRate ?? ''}
            />
          </form>
        </Dialog>
      )}
    </section>
  )
}
