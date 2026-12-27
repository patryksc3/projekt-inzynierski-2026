import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AppShell, type Page } from '@/components/app-shell'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AuthScreen } from '@/features/auth-screen'
import { Dashboard } from '@/features/dashboard'
import { Devices } from '@/features/devices'
import { Library } from '@/features/library'
import { Playlists } from '@/features/playlists'
import { Schedules } from '@/features/schedules'
import { isUnauthorized } from '@/lib/api'
import {
  devicesQueryKey,
  listDevices,
  listHeartbeats,
  heartbeatsQueryKey,
} from '@/lib/devices-api'
import { listPlaylists, playlistsQueryKey } from '@/lib/playlists-api'
import { listSchedules, schedulesQueryKey } from '@/lib/schedules-api'
import {
  listMedia,
  mediaQueryKey,
  sessionExpiredMessage,
  type LibrarySession,
} from '@/lib/media-api'
import { ContentLoading, ContentError } from '@/components/content-loading'
import './App.css'

const pageTitles: Record<Page, string> = {
  dashboard: 'Pulpit',
  library: 'Biblioteka mediów',
  devices: 'Urządzenia',
  playlists: 'Playlisty',
  schedules: 'Harmonogram',
}

function currentPage(): Page {
  const hash = window.location.hash
  if (hash === '#library') return 'library'
  if (hash === '#devices') return 'devices'
  if (hash === '#playlists') return 'playlists'
  if (hash === '#schedules') return 'schedules'
  return 'dashboard'
}

export default function App() {
  const [page, setPage] = useState<Page>(currentPage)
  const [search, setSearch] = useState('')
  const [aboutOpen, setAboutOpen] = useState(false)
  const [{ session, message }, setAuth] = useState<{
    session?: LibrarySession
    message?: string
  }>({})
  const queryClient = useQueryClient()
  const isDashboard = page === 'dashboard'
  const isSchedulesPage = page === 'schedules'

  function endSession(ended: LibrarySession, message?: string) {
    setAuth((current) =>
      current.session?.id === ended.id ? { message } : current,
    )
    for (const key of [
      mediaQueryKey,
      devicesQueryKey,
      playlistsQueryKey,
      schedulesQueryKey,
      heartbeatsQueryKey,
    ]) {
      queryClient.removeQueries({ queryKey: key(ended.id) })
    }
  }

  function authenticated<T>(
    load: (token: string, signal: AbortSignal) => Promise<T>,
  ) {
    return async ({ signal }: { signal: AbortSignal }) => {
      if (!session) throw new Error('Zaloguj się, aby pobrać dane.')
      try {
        return await load(session.token, signal)
      } catch (error) {
        if (isUnauthorized(error)) endSession(session, sessionExpiredMessage)
        throw error
      }
    }
  }

  const refreshInterval = isDashboard ? 60_000 : false
  const libraryQuery = useQuery({
    queryKey: mediaQueryKey(session?.id),
    queryFn: authenticated(listMedia),
    enabled: (page === 'library' || isDashboard) && !!session,
    refetchInterval: refreshInterval,
    retry: false,
  })
  const devicesQuery = useQuery({
    queryKey: devicesQueryKey(session?.id),
    queryFn: authenticated(listDevices),
    enabled:
      (page === 'devices' || isSchedulesPage || isDashboard) && !!session,
    refetchInterval: refreshInterval,
    retry: false,
  })
  const playlistsQuery = useQuery({
    queryKey: playlistsQueryKey(session?.id),
    queryFn: authenticated(listPlaylists),
    enabled:
      (page === 'playlists' || isSchedulesPage || isDashboard) && !!session,
    refetchInterval: refreshInterval,
    retry: false,
  })
  const schedulesQuery = useQuery({
    queryKey: schedulesQueryKey(session?.id),
    queryFn: authenticated(listSchedules),
    enabled: (isSchedulesPage || isDashboard) && !!session,
    refetchInterval: refreshInterval,
    retry: false,
  })
  const heartbeatQuery = useQuery({
    queryKey: heartbeatsQueryKey(session?.id),
    queryFn: authenticated(listHeartbeats),
    enabled: isDashboard && !!session,
    refetchInterval: isDashboard ? 15_000 : false,
    retry: false,
  })

  useEffect(() => {
    const onHashChange = () => setPage(currentPage())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const title = session ? pageTitles[page] : 'Dostęp do panelu'
    document.title = `${title} — pixto`
  }, [page, session])

  if (!session) {
    return (
      <AuthScreen
        message={message}
        onSignIn={(session) => setAuth({ session })}
      />
    )
  }

  const navigate = (next: Page) => {
    window.location.hash = next
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const pageQueries = {
    dashboard: [
      schedulesQuery,
      devicesQuery,
      playlistsQuery,
      libraryQuery,
      heartbeatQuery,
    ],
    library: [libraryQuery],
    devices: [devicesQuery],
    playlists: [playlistsQuery],
    schedules: [schedulesQuery, playlistsQuery, devicesQuery],
  }[page]
  const [currentQuery] = pageQueries
  const failedSections = isDashboard
    ? [
        schedulesQuery.isError && 'harmonogram',
        devicesQuery.isError && 'urządzenia',
        playlistsQuery.isError && 'playlisty',
        libraryQuery.isError && 'biblioteka',
        heartbeatQuery.isError && 'sygnały urządzeń',
      ].filter(Boolean)
    : []

  function refreshPage() {
    for (const query of pageQueries) void query.refetch()
  }

  return (
    <AppShell
      page={page}
      navigate={navigate}
      onHelp={() => setAboutOpen(true)}
      accountLogin={session.login}
      onSignOut={() => {
        setAboutOpen(false)
        endSession(session)
      }}
      mediaCount={libraryQuery.data?.length}
      isFetching={pageQueries.some((query) => query.isFetching)}
      onRefresh={refreshPage}
    >
      {failedSections.length > 0 ? (
        <p className="refresh-error" role="alert">
          Brak aktualnych danych ({failedSections.join(', ')}).{' '}
          <button onClick={refreshPage}>Ponów próbę</button>
        </p>
      ) : (
        currentQuery.isRefetchError && (
          <p className="refresh-error" role="alert">
            Nie udało się odświeżyć danych. Wyświetlamy ostatnią pobraną wersję.{' '}
            <button onClick={refreshPage}>Ponów próbę</button>
          </p>
        )
      )}
      {(
        isDashboard
          ? pageQueries.every((query) => query.isPending)
          : currentQuery.isPending
      ) ? (
        <ContentLoading page={page} paused={currentQuery.isPaused} />
      ) : isDashboard ? (
        <Dashboard
          media={libraryQuery.data}
          playlists={playlistsQuery.data}
          schedules={schedulesQuery.data}
          devices={devicesQuery.data}
          heartbeats={heartbeatQuery.isError ? undefined : heartbeatQuery.data}
          navigate={navigate}
        />
      ) : page === 'library' && libraryQuery.data ? (
        <Library
          key={session.id}
          media={libraryQuery.data}
          session={session}
          search={search}
          onSearch={setSearch}
          onSessionExpired={() => endSession(session, sessionExpiredMessage)}
        />
      ) : page === 'devices' && devicesQuery.data ? (
        <Devices
          key={session.id}
          devices={devicesQuery.data}
          session={session}
          onSessionExpired={() => endSession(session, sessionExpiredMessage)}
        />
      ) : page === 'playlists' && playlistsQuery.data ? (
        <Playlists
          key={session.id}
          playlists={playlistsQuery.data}
          session={session}
          onSessionExpired={() => endSession(session, sessionExpiredMessage)}
        />
      ) : isSchedulesPage && schedulesQuery.data ? (
        <Schedules
          key={session.id}
          schedules={schedulesQuery.data}
          playlists={playlistsQuery.data}
          devices={devicesQuery.data}
          lookupError={
            playlistsQuery.error?.message ?? devicesQuery.error?.message
          }
          session={session}
          onSessionExpired={() => endSession(session, sessionExpiredMessage)}
        />
      ) : (
        <ContentError
          message={currentQuery.error?.message}
          onRetry={refreshPage}
        />
      )}
      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Jak korzystać z pixto?</DialogTitle>
            <DialogDescription>
              Dodaj zdjęcia i filmy do biblioteki, a następnie ułóż z nich
              playlistę. W zakładce Urządzenia sparuj ekran i przypisz mu emisję
              w harmonogramie.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Plan dnia pokazuje terminy w lokalnej strefie czasowej. W sekcji
            Urządzenia sprawdzisz, które ekrany wysłały sygnał w ostatniej
            minucie i jaki plik zgłosiły.
          </p>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
