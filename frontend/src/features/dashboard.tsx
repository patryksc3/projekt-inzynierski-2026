import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Files,
  ListVideo,
  Monitor,
} from 'lucide-react'
import type { Page } from '@/components/app-shell'
import { PageLink } from '@/components/page-link'
import { MediaCard } from '@/components/media-card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MediaDetails } from '@/features/library'
import { formatPlaylistDuration, type SavedPlaylist } from '@/lib/playlists-api'
import type { Device, Heartbeat } from '@/lib/devices-api'
import type { LibraryMedia } from '@/lib/media-api'
import type { SavedSchedule } from '@/lib/schedules-api'

interface DashboardProps {
  media?: LibraryMedia[]
  playlists?: SavedPlaylist[]
  devices?: Device[]
  schedules?: SavedSchedule[]
  heartbeats?: Record<string, Heartbeat>
  navigate: (page: Page) => void
}

const date = new Intl.DateTimeFormat('pl-PL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const shortDate = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const time = new Intl.DateTimeFormat('pl-PL', {
  hour: '2-digit',
  minute: '2-digit',
})
const dayLabel = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
})

function startOfDay(timestamp: number, offset = 0) {
  const local = new Date(timestamp)
  return new Date(
    local.getFullYear(),
    local.getMonth(),
    local.getDate() + offset,
  ).getTime()
}

function forDay(schedules: SavedSchedule[] | undefined, day: number) {
  const tomorrow = startOfDay(day, 1)
  return schedules?.filter(
    (s) => Date.parse(s.startsAt) < tomorrow && Date.parse(s.endsAt) > day,
  )
}

function isActive(schedule: SavedSchedule, now: number) {
  return (
    Date.parse(schedule.startsAt) <= now && now < Date.parse(schedule.endsAt)
  )
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="px-5 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

function DayPlan({
  schedules,
  devices,
  playlists,
  now,
  navigate,
}: Pick<DashboardProps, 'schedules' | 'devices' | 'playlists' | 'navigate'> & {
  now: number
}) {
  const [selected, setSelected] = useState<number>()
  const today = startOfDay(now)
  const day = selected ?? today
  const tomorrow = startOfDay(day, 1)
  const entries = forDay(schedules, day)
  const deviceNames = new Map(devices?.map((d) => [d.id, d.name]))
  const playlistNames = new Map(playlists?.map((p) => [p.id, p.name]))
  const next = schedules?.find((s) => Date.parse(s.startsAt) >= tomorrow)
  function moveDay(offset: number) {
    const target = startOfDay(day, offset)
    setSelected(target === today ? undefined : target)
  }
  return (
    <section className="surface">
      <div className="surface-heading flex-wrap">
        <div>
          <h2>Plan dnia</h2>
          <p aria-live="polite">
            {date.format(day)} · {time.resolvedOptions().timeZone}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            aria-label="Poprzedni dzień"
            onClick={() => moveDay(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelected(undefined)}
            disabled={day === today}
          >
            Dzisiaj
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Następny dzień"
            onClick={() => moveDay(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      {!entries ? (
        <Empty>Brak danych o emisjach.</Empty>
      ) : entries.length === 0 ? (
        <Empty>
          Na ten dzień nie zaplanowano emisji.
          {next && (
            <button
              className="mx-auto mt-3 block text-(--brand) hover:underline"
              onClick={() => setSelected(startOfDay(Date.parse(next.startsAt)))}
            >
              Następna emisja · {shortDate.format(Date.parse(next.startsAt))}
            </button>
          )}
        </Empty>
      ) : (
        <ol
          key={day}
          className="max-h-96 divide-y divide-border overflow-y-auto"
        >
          {entries.map((s) => {
            const start = Date.parse(s.startsAt)
            const end = Date.parse(s.endsAt)
            const active = isActive(s, now)
            const past = end <= now
            return (
              <li key={s.id}>
                <PageLink
                  page="schedules"
                  navigate={navigate}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-4 hover:bg-white/3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-6"
                >
                  <div
                    className={`grid w-16 gap-1 border-r-2 text-sm tabular-nums ${active ? 'border-(--brand)' : 'border-border'}`}
                  >
                    <time dateTime={s.startsAt}>
                      {start < day && (
                        <span className="block text-xs text-muted-foreground">
                          {dayLabel.format(start)}
                        </span>
                      )}
                      {time.format(start)}
                    </time>
                    <time
                      dateTime={s.endsAt}
                      className="text-xs text-muted-foreground"
                    >
                      {end >= tomorrow && (
                        <span className="block">{dayLabel.format(end)}</span>
                      )}
                      {time.format(end)}
                    </time>
                  </div>
                  <div className="text-xs wrap-anywhere text-muted-foreground">
                    <strong className="mb-1 block text-sm font-medium text-foreground">
                      {s.name}
                    </strong>
                    {playlistNames.get(s.playlistId) ?? 'Brak danych playlisty'}{' '}
                    ·{' '}
                    {s.deviceIds
                      .map((id) => deviceNames.get(id) ?? 'Nieznane urządzenie')
                      .join(', ')}
                  </div>
                  <span
                    className={`col-start-2 w-fit rounded-md px-2 py-1 text-[11px] sm:col-start-3 ${active ? 'bg-violet-400/12 text-(--brand)' : past ? 'text-muted-foreground' : 'bg-white/5 text-foreground'}`}
                  >
                    {active ? 'Teraz' : past ? 'Zakończona' : 'Zaplanowana'}
                  </span>
                </PageLink>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function Panel({
  title,
  description,
  page,
  navigate,
  children,
}: {
  title: string
  description?: string
  page: Page
  navigate: DashboardProps['navigate']
  children: ReactNode
}) {
  return (
    <section className="surface">
      <div className="surface-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        <PageLink
          page={page}
          navigate={navigate}
          aria-label={`Pokaż wszystkie: ${title}`}
          className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
        >
          Wszystkie <ArrowRight size={14} />
        </PageLink>
      </div>
      {children}
    </section>
  )
}

function recent(heartbeat: Heartbeat | undefined, now: number) {
  return (
    !!heartbeat &&
    heartbeat.timestamp >= now - 60_000 &&
    heartbeat.timestamp <= now + 15_000
  )
}

function DeviceStatus({
  device,
  media,
  now,
  heartbeats,
}: Pick<DashboardProps, 'heartbeats' | 'media'> & {
  device: Device
  now: number
}) {
  const signal = heartbeats?.[device.id]
  const online = recent(signal, now)
  const file = signal?.currentMediaId
  const subtitle = !heartbeats
    ? 'Brak danych o sygnale'
    : !signal
      ? 'Brak zgłoszeń'
      : !online
        ? `Ostatni sygnał · ${shortDate.format(signal.timestamp)}`
        : file
          ? (media?.find((m) => m.id === file)?.name ?? 'Brak nazwy materiału')
          : 'Brak zgłoszonego materiału'
  return (
    <li className="flex items-center gap-3 px-4 py-4 sm:px-6">
      <Monitor size={17} className="shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 text-sm wrap-anywhere">
        {device.name}
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {online && (
        <span
          className="flex items-center gap-1.5 rounded-md bg-emerald-400/10 px-2 py-1 text-[11px] text-emerald-300"
          title="Sygnał w ostatniej minucie"
        >
          <span className="size-1.5 rounded-full bg-current" />
          Online
        </span>
      )}
    </li>
  )
}

export function Dashboard({
  media,
  devices,
  playlists,
  schedules,
  heartbeats,
  navigate,
}: DashboardProps) {
  const [now, setNow] = useState(Date.now)
  const [preview, setPreview] = useState<{
    type: 'media' | 'playlist'
    id: string
  }>()
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, 10_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  const today = forDay(schedules, startOfDay(now))
  const online = devices?.filter((d) => recent(heartbeats?.[d.id], now)).length
  const images = media?.filter((m) => m.kind === 'image').length ?? 0
  const summary = [
    {
      page: 'schedules',
      title: 'Emisje dzisiaj',
      icon: CalendarDays,
      value: today?.length,
      detail: `Teraz w planie: ${today?.filter((s) => isActive(s, now)).length}`,
    },
    {
      page: 'devices',
      title: 'Urządzenia',
      icon: Monitor,
      value: devices?.length,
      detail: heartbeats ? `Online: ${online}` : 'Brak danych o sygnale',
    },
    {
      page: 'playlists',
      title: 'Playlisty',
      icon: ListVideo,
      value: playlists?.length,
      detail: `Pozycje: ${playlists?.reduce((total, p) => total + p.items.length, 0)}`,
    },
    {
      page: 'library',
      title: 'Materiały',
      icon: Files,
      value: media?.length,
      detail: `Zdjęcia: ${images} · Filmy: ${(media?.length ?? 0) - images}`,
    },
  ] as const
  const playlist =
    preview?.type === 'playlist' && playlists?.find((p) => p.id === preview.id)
  const item =
    preview?.type === 'media' && media?.find((m) => m.id === preview.id)

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Przegląd</h1>
          <p className="first-letter:uppercase">{date.format(now)}</p>
        </div>
        <Button
          onClick={() => navigate('schedules')}
          aria-label="Otwórz harmonogram"
        >
          <CalendarDays />
          Harmonogram
          <ArrowRight />
        </Button>
      </div>
      <section className="summary-grid" aria-label="Podsumowanie">
        {summary.map(({ page, title, icon: Icon, value, detail }) => (
          <PageLink
            key={page}
            className="summary-card"
            page={page}
            navigate={navigate}
          >
            <div className="summary-label">
              {title}
              <Icon size={16} />
            </div>
            <div className="summary-value">
              {value ?? '—'}
              <span>{value === undefined ? 'Brak danych' : detail}</span>
            </div>
          </PageLink>
        ))}
      </section>
      <div className="dashboard-bottom">
        <DayPlan
          schedules={schedules}
          devices={devices}
          playlists={playlists}
          now={now}
          navigate={navigate}
        />
        <Panel
          page="devices"
          title="Urządzenia"
          description="Ostatni sygnał i zgłoszony materiał"
          navigate={navigate}
        >
          {!devices?.length ? (
            <Empty>
              {devices
                ? 'Nie dodano jeszcze urządzeń.'
                : 'Brak danych o urządzeniach.'}
            </Empty>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {devices.map((device) => (
                <DeviceStatus
                  key={device.id}
                  device={device}
                  media={media}
                  now={now}
                  heartbeats={heartbeats}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <div className="dashboard-bottom">
        <Panel page="playlists" title="Playlisty" navigate={navigate}>
          {!playlists?.length ? (
            <Empty>
              {playlists
                ? 'Nie utworzono jeszcze playlist.'
                : 'Brak danych o playlistach.'}
            </Empty>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {playlists.map((p) => (
                <li key={p.id}>
                  <button
                    className="flex w-full items-center gap-3 px-4 py-4 text-left text-sm hover:bg-white/3 sm:px-6"
                    onClick={() => setPreview({ type: 'playlist', id: p.id })}
                  >
                    <ListVideo className="shrink-0 text-(--brand)" size={18} />
                    <span className="flex-1 wrap-anywhere">
                      {p.name}
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Materiały: {p.items.length}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatPlaylistDuration(p.items)}
                    </span>
                    <ChevronRight
                      className="shrink-0 text-muted-foreground"
                      size={15}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel page="library" title="Ostatnie materiały" navigate={navigate}>
          {!media?.length ? (
            <Empty>
              {media ? 'Biblioteka jest pusta.' : 'Brak danych o materiałach.'}
            </Empty>
          ) : (
            <div className="media-grid recent-grid">
              {media.slice(0, 4).map((m) => (
                <MediaCard
                  key={m.id}
                  item={m}
                  onSelect={(m) => setPreview({ type: 'media', id: m.id })}
                />
              ))}
            </div>
          )}
        </Panel>
      </div>
      <Dialog
        open={!!(playlist || item)}
        onOpenChange={(open) => {
          if (!open) setPreview(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pr-6 wrap-anywhere">
              {playlist ? playlist.name : item && item.name}
            </DialogTitle>
            <DialogDescription>
              {playlist
                ? `Kolejność emisji · ${formatPlaylistDuration(playlist.items)}`
                : 'Szczegóły materiału'}
            </DialogDescription>
          </DialogHeader>
          {item && <MediaDetails item={item} />}
          {playlist && (
            <ol className="max-h-[55vh] divide-y divide-border overflow-y-auto text-sm">
              {playlist.items.map((entry, i) => (
                <li className="flex justify-between gap-4 py-3" key={entry.id}>
                  <span className="wrap-anywhere">
                    {i + 1}. {entry.originalName}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {entry.durationSeconds} s
                  </span>
                </li>
              ))}
            </ol>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
