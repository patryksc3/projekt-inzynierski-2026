import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScheduleEditor } from '@/features/schedule-editor'
import { ApiError, isUnauthorized } from '@/lib/api'
import type { Device } from '@/lib/devices-api'
import type { LibrarySession } from '@/lib/media-api'
import type { SavedPlaylist } from '@/lib/playlists-api'
import {
  deleteSchedule,
  saveSchedule,
  schedulesQueryKey,
  type SavedSchedule,
  type ScheduleInput,
} from '@/lib/schedules-api'

const dateTimeFormat = new Intl.DateTimeFormat('pl-PL', {
  dateStyle: 'medium',
  timeStyle: 'short',
})
const timeZone = dateTimeFormat.resolvedOptions().timeZone

type ScheduleDialog =
  | { type: 'create' }
  | { type: 'edit'; schedule: SavedSchedule }
  | { type: 'delete'; schedule: SavedSchedule }

export function Schedules({
  schedules,
  playlists,
  devices,
  lookupError,
  session,
  onSessionExpired,
}: {
  schedules: SavedSchedule[]
  playlists?: SavedPlaylist[]
  devices?: Device[]
  lookupError?: string
  session: LibrarySession
  onSessionExpired: () => void
}) {
  const [dialog, setDialog] = useState<ScheduleDialog | null>(null)
  const [notice, setNotice] = useState('')
  const pageTitleRef = useRef<HTMLHeadingElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const queryKey = schedulesQueryKey(session.id)

  async function updateCache(
    update: (items: SavedSchedule[]) => SavedSchedule[],
  ) {
    await queryClient.cancelQueries({ queryKey, exact: true })
    queryClient.setQueryData<SavedSchedule[]>(
      queryKey,
      (items) => items && update(items),
    )
    void queryClient.invalidateQueries({ queryKey, exact: true })
  }

  function handleError(error: Error) {
    if (isUnauthorized(error)) onSessionExpired()
    if (error instanceof ApiError && error.status === 404) {
      void queryClient.invalidateQueries({ queryKey, exact: true })
    }
  }

  const save = useMutation({
    mutationFn: ({ input, id }: { input: ScheduleInput; id?: string }) =>
      saveSchedule(session.token, input, id),
    onError: handleError,
    onSuccess: async (schedule) => {
      await updateCache((items) => [
        ...items.filter((item) => item.id !== schedule.id),
        schedule,
      ])
      setNotice(`Zapisano emisję „${schedule.name}”.`)
      setDialog(null)
    },
  })
  const remove = useMutation({
    mutationFn: (schedule: SavedSchedule) =>
      deleteSchedule(session.token, schedule.id),
    onError: handleError,
    onSuccess: async (_, schedule) => {
      await updateCache((items) =>
        items.filter((item) => item.id !== schedule.id),
      )
      setNotice(`Usunięto emisję „${schedule.name}”.`)
      setDialog(null)
    },
  })

  const busy = save.isPending || remove.isPending
  const editing = dialog?.type === 'edit' ? dialog.schedule : undefined
  const playlistNames = new Map(playlists?.map(({ id, name }) => [id, name]))
  const deviceNames = new Map(devices?.map(({ id, name }) => [id, name]))
  const orderedSchedules = [...schedules].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  )
  const prerequisites = playlists?.length === 0 || devices?.length === 0
  const canCreate = Boolean(playlists?.length && devices?.length)

  function openDialog(next: ScheduleDialog, trigger: HTMLButtonElement) {
    triggerRef.current = trigger
    save.reset()
    remove.reset()
    setNotice('')
    setDialog(next)
  }

  return (
    <>
      <section className="page-heading">
        <div>
          <h1 ref={pageTitleRef} tabIndex={-1}>
            Harmonogram
          </h1>
          <p>Zaplanuj odtwarzanie playlist na wybranych ekranach.</p>
        </div>
        <Button
          disabled={!canCreate}
          onClick={(event) =>
            openDialog({ type: 'create' }, event.currentTarget)
          }
        >
          <Plus size={17} />
          Nowa emisja
        </Button>
      </section>

      {lookupError ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {lookupError}
        </p>
      ) : prerequisites ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Dodaj co najmniej jedną playlistę i jedno urządzenie, aby zaplanować
          emisję.
        </p>
      ) : (
        !canCreate && (
          <p className="mb-4 text-sm text-muted-foreground" role="status">
            Wczytywanie playlist i urządzeń…
          </p>
        )
      )}
      {notice && (
        <p className="mb-4 text-sm wrap-anywhere" role="status">
          {notice}
        </p>
      )}

      <section className="surface" aria-label="Lista emisji">
        {orderedSchedules.length === 0 ? (
          <div className="empty-state">
            <CalendarDays aria-hidden="true" />
            <h2>Brak zaplanowanych emisji</h2>
          </div>
        ) : (
          <>
            <div className="surface-heading">
              <div>
                <h2>Emisje</h2>
                <p>Strefa czasowa · {timeZone}</p>
              </div>
            </div>
            <ul role="list" className="divide-y divide-border">
              {orderedSchedules.map((schedule) => (
                <li
                  key={schedule.id}
                  className="grid items-start gap-3 px-4 py-4 text-sm sm:px-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                >
                  <div className="min-w-0 wrap-anywhere">
                    <h3 className="font-semibold">{schedule.name}</h3>
                    <p className="text-muted-foreground">
                      {playlistNames.get(schedule.playlistId) ??
                        'Playlista niedostępna'}
                    </p>
                  </div>
                  <div className="text-muted-foreground">
                    <time dateTime={schedule.startsAt}>
                      {dateTimeFormat.format(new Date(schedule.startsAt))}
                    </time>
                    {' – '}
                    <time dateTime={schedule.endsAt}>
                      {dateTimeFormat.format(new Date(schedule.endsAt))}
                    </time>
                  </div>
                  <p className="min-w-0 text-muted-foreground wrap-anywhere">
                    {schedule.deviceIds
                      .map(
                        (id) => deviceNames.get(id) ?? 'Urządzenie niedostępne',
                      )
                      .join(', ') || 'Bez przypisanych urządzeń'}
                  </p>
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        !playlists?.length ||
                        !devices ||
                        (!devices.length && schedule.deviceIds.length > 0)
                      }
                      aria-label={`Edytuj emisję ${schedule.name}`}
                      onClick={(event) =>
                        openDialog(
                          { type: 'edit', schedule },
                          event.currentTarget,
                        )
                      }
                    >
                      <Pencil size={15} />
                      Edytuj
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Usuń emisję ${schedule.name}`}
                      title="Usuń emisję"
                      onClick={(event) =>
                        openDialog(
                          { type: 'delete', schedule },
                          event.currentTarget,
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDialog(null)
        }}
      >
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
          showCloseButton={!busy}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const trigger = triggerRef.current
            if (trigger?.isConnected && !trigger.disabled) trigger.focus()
            else pageTitleRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {dialog?.type === 'delete'
                ? 'Usunąć emisję?'
                : editing
                  ? 'Edytuj emisję'
                  : 'Nowa emisja'}
            </DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {dialog?.type === 'delete'
                ? `Emisja „${dialog.schedule.name}” zostanie usunięta z harmonogramu.`
                : `Strefa czasowa · ${timeZone}`}
            </DialogDescription>
          </DialogHeader>
          {dialog?.type === 'delete' ? (
            <>
              {remove.error && (
                <p
                  role="alert"
                  className="text-sm text-destructive wrap-anywhere"
                >
                  {remove.error.message}
                </p>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline" disabled={busy}>
                    Anuluj
                  </Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => remove.mutate(dialog.schedule)}
                >
                  {busy ? 'Usuwanie…' : 'Usuń emisję'}
                </Button>
              </DialogFooter>
            </>
          ) : (
            dialog &&
            playlists &&
            devices && (
              <ScheduleEditor
                key={editing?.id ?? 'new'}
                schedule={editing}
                playlists={playlists}
                devices={devices}
                saving={busy}
                error={save.error?.message}
                onSave={(input) => save.mutate({ input, id: editing?.id })}
              />
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
