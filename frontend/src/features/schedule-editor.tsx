import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Device } from '@/lib/devices-api'
import type { SavedPlaylist } from '@/lib/playlists-api'
import type { SavedSchedule, ScheduleInput } from '@/lib/schedules-api'

const maxNameLength = 128

function localInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return Number.isFinite(local.getTime())
    ? local.toISOString().slice(0, 16)
    : ''
}

function scheduleTime(value: FormDataEntryValue | null, previous?: string) {
  if (typeof value !== 'string' || value.length !== 16) return null

  // Keep the exact instant for unchanged fields, including seconds and DST offsets.
  if (previous && value === localInputValue(new Date(previous))) return previous
  const date = new Date(value)
  return value === localInputValue(date) ? date.toISOString() : null
}

export function ScheduleEditor({
  schedule,
  playlists,
  devices,
  saving,
  error,
  onSave,
}: {
  schedule?: SavedSchedule
  playlists: SavedPlaylist[]
  devices: Device[]
  saving: boolean
  error?: string
  onSave: (input: ScheduleInput) => void
}) {
  const [formError, setFormError] = useState('')
  const message = formError || error

  function submitSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const playlistId = String(form.get('playlistId') ?? '')
    const deviceIds = form.getAll('deviceId').map(String)
    const startsAt = scheduleTime(form.get('startsAt'), schedule?.startsAt)
    const endsAt = scheduleTime(form.get('endsAt'), schedule?.endsAt)

    if (!name || name.length > maxNameLength) {
      setFormError(`Wpisz nazwę od 1 do ${maxNameLength} znaków.`)
    } else if (!playlists.some((playlist) => playlist.id === playlistId)) {
      setFormError('Wybierz playlistę.')
    } else if (
      !startsAt ||
      !endsAt ||
      Date.parse(endsAt) <= Date.parse(startsAt)
    ) {
      setFormError(
        'Podaj poprawny termin. Zakończenie musi wypadać po rozpoczęciu.',
      )
    } else if (!deviceIds.length && schedule?.deviceIds.length !== 0) {
      setFormError('Wybierz co najmniej jedno urządzenie.')
    } else {
      setFormError('')
      onSave({ name, playlistId, startsAt, endsAt, deviceIds })
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submitSchedule}>
      <fieldset className="grid min-w-0 gap-4" disabled={saving}>
        <label className="grid gap-2 text-sm font-medium">
          Nazwa emisji
          <Input
            name="name"
            required
            maxLength={maxNameLength}
            defaultValue={schedule?.name}
          />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Playlista
          <select
            name="playlistId"
            className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            required
            defaultValue={
              playlists.some((playlist) => playlist.id === schedule?.playlistId)
                ? schedule?.playlistId
                : ''
            }
          >
            <option value="" disabled>
              Wybierz playlistę
            </option>
            {playlists.map((playlist) => (
              <option value={playlist.id} key={playlist.id}>
                {playlist.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            Rozpoczęcie
            <Input
              type="datetime-local"
              name="startsAt"
              required
              defaultValue={
                schedule && localInputValue(new Date(schedule.startsAt))
              }
            />
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            Zakończenie
            <Input
              type="datetime-local"
              name="endsAt"
              required
              defaultValue={
                schedule && localInputValue(new Date(schedule.endsAt))
              }
            />
          </label>
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium">Urządzenia</legend>
          {devices.length ? (
            <div className="grid max-h-36 overflow-y-auto rounded-md border border-input">
              {devices.map((device) => (
                <label
                  key={device.id}
                  className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    name="deviceId"
                    value={device.id}
                    defaultChecked={schedule?.deviceIds.includes(device.id)}
                    className="size-4 shrink-0 accent-primary"
                  />
                  <span className="wrap-anywhere">{device.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Brak dostępnych urządzeń.
            </p>
          )}
        </fieldset>
      </fieldset>
      {message && (
        <p className="text-sm text-destructive wrap-anywhere" role="alert">
          {message}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={saving}>
            Anuluj
          </Button>
        </DialogClose>
        <Button type="submit" disabled={saving}>
          {saving ? 'Zapisywanie…' : 'Zapisz emisję'}
        </Button>
      </DialogFooter>
    </form>
  )
}
