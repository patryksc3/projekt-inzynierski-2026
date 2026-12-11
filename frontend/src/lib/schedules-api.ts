import { ApiError, request } from '@/lib/api'

export interface ScheduleInput {
  name: string
  playlistId: string
  startsAt: string
  endsAt: string
  deviceIds: string[]
}

export interface SavedSchedule extends ScheduleInput {
  id: string
}

const schedulesPath = '/api/schedules'

export const schedulesQueryKey = (sessionId?: number) =>
  ['schedules', sessionId] as const

function toSchedule(data: unknown): SavedSchedule {
  if (
    typeof data !== 'object' ||
    data === null ||
    !('id' in data) ||
    typeof data.id !== 'string' ||
    !('name' in data) ||
    typeof data.name !== 'string' ||
    !('playlistId' in data) ||
    typeof data.playlistId !== 'string' ||
    !('startsAt' in data) ||
    typeof data.startsAt !== 'string' ||
    !('endsAt' in data) ||
    typeof data.endsAt !== 'string' ||
    !(Date.parse(data.startsAt) < Date.parse(data.endsAt)) ||
    !('deviceIds' in data) ||
    !Array.isArray(data.deviceIds) ||
    data.deviceIds.some((id: unknown) => typeof id !== 'string')
  ) {
    throw new Error('Serwer zwrócił nieprawidłowy harmonogram.')
  }
  return {
    id: data.id,
    name: data.name,
    playlistId: data.playlistId,
    startsAt: data.startsAt,
    endsAt: data.endsAt,
    deviceIds: data.deviceIds,
  }
}

export async function listSchedules(token: string, signal: AbortSignal) {
  const response = await request(
    schedulesPath,
    { headers: { Authorization: `Bearer ${token}` }, signal },
    'Nie udało się pobrać emisji.',
  )
  const items: unknown = await response.json()
  if (!Array.isArray(items)) {
    throw new Error('Serwer zwrócił nieprawidłową listę emisji.')
  }
  return items.map(toSchedule)
}

export async function saveSchedule(
  token: string,
  input: ScheduleInput,
  id?: string,
) {
  const failure = 'Nie udało się zapisać emisji.'
  try {
    const response = await request(
      id ? `${schedulesPath}/${encodeURIComponent(id)}` : schedulesPath,
      {
        method: id ? 'PUT' : 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      },
      failure,
    )
    return toSchedule(await response.json())
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && id) {
      throw new ApiError(404, 'Ta emisja została już usunięta.')
    }
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.message === failure
    ) {
      throw new ApiError(
        409,
        'Wybrane urządzenie ma już zaplanowaną emisję w tym czasie.',
      )
    }
    throw error
  }
}

export async function deleteSchedule(token: string, id: string) {
  try {
    await request(
      `${schedulesPath}/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
      'Nie udało się usunąć emisji.',
    )
  } catch (error) {
    // The target may have been removed since the list was fetched.
    if (!(error instanceof ApiError && error.status === 404)) throw error
  }
}
