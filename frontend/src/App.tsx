import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock3, FileImage, Film, Info, Monitor, Play } from 'lucide-react'
import { AppShell, type Page } from '@/components/app-shell'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { MediaArtwork } from '@/components/media-artwork'
import { AuthScreen } from '@/features/auth-screen'
import { Dashboard } from '@/features/dashboard'
import { Devices } from '@/features/devices'
import { Library } from '@/features/library'
import { Playlists } from '@/features/playlists'
import { Schedules } from '@/features/schedules'
import { isUnauthorized } from '@/lib/api'
import { contentQueryOptions } from '@/lib/content-query'
import { devicesQueryKey, listDevices } from '@/lib/devices-api'
import { listPlaylists, playlistsQueryKey } from '@/lib/playlists-api'
import { listSchedules, schedulesQueryKey } from '@/lib/schedules-api'
import {
  listMedia,
  mediaQueryKey,
  sessionExpiredMessage,
  type LibrarySession,
} from '@/lib/media-api'
import { ContentLoading, ContentError } from '@/components/content-loading'
import type { MediaItem, Playlist } from '@/types/content'
import './App.css'

type Preview =
  | { type: 'media'; item: MediaItem }
  | { type: 'playlist'; item: Playlist }
  | { type: 'about' }
  | null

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
  const [preview, setPreview] = useState<Preview>(null)
  const [{ session, message }, setAuth] = useState<{
    session?: LibrarySession
    message?: string
  }>({})
  const queryClient = useQueryClient()
  const isSchedulesPage = page === 'schedules'

  function endSession(ended: LibrarySession, message?: string) {
    setAuth((current) =>
      current.session?.id === ended.id ? { message } : current,
    )
    queryClient.removeQueries({
      queryKey: mediaQueryKey(ended.id),
      exact: true,
    })
    queryClient.removeQueries({
      queryKey: devicesQueryKey(ended.id),
      exact: true,
    })
    queryClient.removeQueries({ queryKey: playlistsQueryKey(ended.id) })
    queryClient.removeQueries({
      queryKey: schedulesQueryKey(ended.id),
      exact: true,
    })
  }

  const contentQuery = useQuery({
    ...contentQueryOptions,
    enabled: page === 'dashboard' && !!session,
  })
  const libraryQuery = useQuery({
    queryKey: mediaQueryKey(session?.id),
    queryFn: async ({ signal }) => {
      if (!session) throw new Error('Zaloguj się, aby pobrać bibliotekę.')
      try {
        return await listMedia(session.token, signal)
      } catch (error) {
        if (isUnauthorized(error)) endSession(session, sessionExpiredMessage)
        throw error
      }
    },
    enabled: page === 'library' && !!session,
    retry: false,
  })
  const devicesQuery = useQuery({
    queryKey: devicesQueryKey(session?.id),
    queryFn: async ({ signal }) => {
      if (!session) throw new Error('Zaloguj się, aby pobrać listę urządzeń.')
      try {
        return await listDevices(session.token, signal)
      } catch (error) {
        if (isUnauthorized(error)) endSession(session, sessionExpiredMessage)
        throw error
      }
    },
    enabled: (page === 'devices' || isSchedulesPage) && !!session,
    retry: false,
  })
  const { media = [] } = contentQuery.data ?? {}
  const playlistsQuery = useQuery({
    queryKey: playlistsQueryKey(session?.id),
    queryFn: async ({ signal }) => {
      if (!session) throw new Error('Zaloguj się, aby pobrać playlisty.')
      try {
        return await listPlaylists(session.token, signal)
      } catch (error) {
        if (isUnauthorized(error)) endSession(session, sessionExpiredMessage)
        throw error
      }
    },
    enabled: (page === 'playlists' || isSchedulesPage) && !!session,
    retry: false,
  })
  const schedulesQuery = useQuery({
    queryKey: schedulesQueryKey(session?.id),
    queryFn: async ({ signal }) => {
      if (!session) throw new Error('Zaloguj się, aby pobrać emisje.')
      try {
        return await listSchedules(session.token, signal)
      } catch (error) {
        if (isUnauthorized(error)) endSession(session, sessionExpiredMessage)
        throw error
      }
    },
    enabled: isSchedulesPage && !!session,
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
  const openMedia = (item: MediaItem) => setPreview({ type: 'media', item })
  const openPlaylist = (item: Playlist) =>
    setPreview({ type: 'playlist', item })

  const currentQuery = {
    dashboard: contentQuery,
    library: libraryQuery,
    devices: devicesQuery,
    playlists: playlistsQuery,
    schedules: schedulesQuery,
  }[page]

  function refreshPage() {
    void currentQuery.refetch()
    if (isSchedulesPage) {
      void playlistsQuery.refetch()
      void devicesQuery.refetch()
    }
  }

  return (
    <AppShell
      page={page}
      navigate={navigate}
      onHelp={() => setPreview({ type: 'about' })}
      accountLogin={session.login}
      onSignOut={() => {
        setPreview(null)
        endSession(session)
      }}
      mediaCount={libraryQuery.data?.length}
      isFetching={
        currentQuery.isFetching ||
        (isSchedulesPage &&
          (playlistsQuery.isFetching || devicesQuery.isFetching))
      }
      onRefresh={refreshPage}
    >
      {currentQuery.isRefetchError && (
        <p className="refresh-error" role="alert">
          Nie udało się odświeżyć danych. Wyświetlamy ostatnią pobraną wersję.{' '}
          <button onClick={refreshPage}>Ponów próbę</button>
        </p>
      )}
      {currentQuery.isPending ? (
        <ContentLoading page={page} paused={currentQuery.isPaused} />
      ) : page === 'dashboard' && contentQuery.data ? (
        <Dashboard
          content={contentQuery.data}
          onLibrary={() => navigate('library')}
          onMedia={openMedia}
          onPlaylist={openPlaylist}
          onSchedule={() => navigate('schedules')}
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
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null)
        }}
      >
        <DialogContent className="preview-dialog sm:max-w-155">
          {preview?.type === 'media' && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.item.name}</DialogTitle>
                <DialogDescription>
                  Podgląd przykładowego materiału w bibliotece.
                </DialogDescription>
              </DialogHeader>
              <MediaArtwork
                kind={preview.item.artwork}
                className="dialog-artwork"
              />
              <div className="media-metadata">
                <div>
                  <span>Typ pliku</span>
                  <strong>
                    {preview.item.kind === 'video' ? 'Film' : 'Zdjęcie'} ·{' '}
                    {preview.item.format}
                  </strong>
                </div>
                <div>
                  <span>Rozmiar</span>
                  <strong>{preview.item.size}</strong>
                </div>
                <div>
                  <span>Czas emisji</span>
                  <strong>{preview.item.duration}</strong>
                </div>
                <div>
                  <span>Dodano</span>
                  <strong>{preview.item.addedAt}</strong>
                </div>
              </div>
              <p className="dialog-note">
                <Info size={15} />
                Grafika demonstracyjna. Podgląd i odtwarzanie plików dodamy po
                podłączeniu API.
              </p>
            </>
          )}
          {preview?.type === 'playlist' && (
            <>
              <DialogHeader>
                <Badge variant="secondary" className="w-fit mb-2">
                  Podgląd playlisty
                </Badge>
                <DialogTitle>{preview.item.name}</DialogTitle>
                <DialogDescription>
                  {preview.item.description}
                </DialogDescription>
              </DialogHeader>
              <div className="playlist-summary">
                <span>
                  <Film size={15} />
                  {preview.item.mediaIds.length} materiały
                </span>
                <span>
                  <Clock3 size={15} />
                  {preview.item.duration}
                </span>
                <span>
                  <Monitor size={15} />
                  Ekran demonstracyjny
                </span>
              </div>
              <ol className="playlist-detail-list">
                {preview.item.mediaIds.map((id, index) => {
                  const item = media.find((m) => m.id === id)!
                  return (
                    <li key={id}>
                      <span className="list-number">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <button
                        onClick={() => openMedia(item)}
                        className="playlist-detail-button"
                      >
                        <MediaArtwork kind={item.artwork} />
                        <span>
                          <strong>{item.name}</strong>
                          <small>
                            {item.kind === 'video' ? (
                              <Film size={12} />
                            ) : (
                              <FileImage size={12} />
                            )}
                            {item.format} · {item.size}
                          </small>
                        </span>
                        <span className="detail-duration">{item.duration}</span>
                        <Play size={15} />
                      </button>
                    </li>
                  )
                })}
              </ol>
              <p className="dialog-note">
                <Info size={15} />
                Kolejność i czasy emisji są przykładowe. Edytor playlist
                powstanie w kolejnym etapie.
              </p>
            </>
          )}
          {preview?.type === 'about' && (
            <>
              <DialogHeader>
                <DialogTitle>Mały komputer. Wielki przekaz.</DialogTitle>
                <DialogDescription>
                  pixto · robocza nazwa projektu inżynierskiego
                </DialogDescription>
              </DialogHeader>
              <p className="about-copy">
                System zdalnego zarządzania i wyświetlania treści
                multimedialnych oparty na Raspberry Pi. Powstaje z myślą o
                szkołach, uczelniach, firmach i ich ekranach informacyjnych.
              </p>
              <div className="about-stage">
                <Badge variant="secondary">Etap 01</Badge>
                <strong>Fundament i projekt interfejsu</strong>
                <p>
                  Biblioteka obsługuje pliki zapisane na serwerze. Pulpit
                  prezentuje przykładowe playlisty i plan dnia.
                </p>
              </div>
              <p className="dialog-note">
                <Info size={15} />
                Integracja panelu z Raspberry Pi jest w przygotowaniu.
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
