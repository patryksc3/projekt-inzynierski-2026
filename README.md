# Pixto — system zarządzania treściami na Raspberry Pi

Projekt inżynierski: zdalne zarządzanie i wyświetlanie filmów oraz zdjęć na ekranie podłączonym do Raspberry Pi. „Pixto” jest roboczą nazwą interfejsu.

## Uruchomienie frontendu

Wymagania: Node.js 22.12 lub nowszy zgodny z Vite, npm.

```sh
cd frontend
npm ci
npm run dev
```

Vite wypisze lokalny adres aplikacji. Pozostałe polecenia: `npm run build` (kontrola TypeScript i build produkcyjny), `npm run preview` (podgląd buildu), `npm run lint` (analiza kodu), `npm run format` i `npm run format:check` (Prettier).

Panel wymaga uruchomionego API z dostępem do PostgreSQL. Przed pierwszym startem skonfiguruj `ConnectionStrings:Default` dla swojej bazy i wygeneruj lokalny klucz JWT. Projekt ma już skonfigurowane `Jwt:Issuer` i `Jwt:Audience`. Jeśli brakuje `Jwt:SigningKey`, uruchom w PowerShellu z głównego katalogu projektu:

```powershell
$jwtBytes = New-Object byte[] 32
$jwtRandom = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $jwtRandom.GetBytes($jwtBytes) } finally { $jwtRandom.Dispose() }
@{ 'Jwt:SigningKey' = [Convert]::ToBase64String($jwtBytes) } |
    ConvertTo-Json -Compress |
    dotnet user-secrets set --project backend/VideoPresenterApi
```

Profil `http` wczytuje lokalne .NET User Secrets w trybie `Development`. Uruchom backend z głównego katalogu projektu:

```sh
dotnet run --project backend/VideoPresenterApi --launch-profile http
```

Jeśli baza jest świeża, zastosuj migracje Entity Framework. Gdy w bazie nie ma użytkowników, panel wyświetli formularz utworzenia pierwszego konta. Po jego utworzeniu zaloguj się w panelu. Vite przekazuje żądania `/api` na `http://localhost:5083`. Zmienna środowiskowa `API_PROXY_TARGET` pozwala wskazać inny adres podczas uruchamiania Vite. W produkcji udostępnij frontend i trasę `/api` pod wspólnym adresem HTTPS.

## Etap 01 — fundament i interfejs

- React, TypeScript w trybie strict, Vite i Tailwind CSS.
- Lokalne komponenty shadcn/ui: Button, Badge, Dialog, Sheet, Input i Tabs. Ikony Lucide, font DM Sans hostowany lokalnie.
- Responsywny pulpit, nawigacja mobilna, biblioteka z wyszukiwaniem, filtrami i sortowaniem.
- Dostępne z klawiatury podglądy materiałów, playlist i planu dnia.
- Nawigacja `#dashboard` / `#library`, obsługująca przyciski wstecz i dalej przeglądarki.

## Pulpit

Po zalogowaniu panel pobiera emisje, listę urządzeń, playlisty i materiały z API. Podsumowanie dotyczy bieżącego dnia, a strzałki w planie pozwalają przejrzeć inne dni. Plan używa lokalnej strefy czasowej przeglądarki. Emisja trwająca przez północ jest widoczna w każdym dniu, w którym trwa.

Etykieta „Teraz” wynika z godzin zapisanych w harmonogramie. Sekcja urządzeń pokazuje ostatni sygnał Raspberry Pi z `GET /api/devices/heartbeats`. Status „Online” oznacza sygnał z ostatnich 60 sekund. Panel wyświetla nazwę pliku na podstawie zgłoszonego `currentMediaId`. Na otwartym pulpicie sygnały odświeżają się co 15 sekund, a pozostałe dane co minutę.

Biblioteka korzysta z API i pozwala przesyłać oraz usuwać pliki po zalogowaniu. Wyszukiwanie i filtry działają w pamięci przeglądarki.

## Struktura

```text
frontend/src/
  components/       # powłoka aplikacji, grafiki i karty materiałów
    ui/             # komponenty shadcn/ui
  features/         # widoki panelu i edytory
  lib/              # klienci API, typy i wspólne narzędzia
  App.tsx           # nawigacja i podglądy
  index.css         # Tailwind i tokeny motywu
  App.css           # układ i responsywność
  media-artwork.css # ikony typów plików
  loading.css       # animacje i stany pobierania
```

## Etap 02 — ciemny motyw i ładowanie danych

- Grafitowe tło i szare powierzchnie; fiolet pozostaje akcentem logo i fokusu klawiatury. Motyw obejmuje także okna dialogowe oraz menu mobilne.
- TanStack Query współdzieli dane między pulpitem a zakładkami w ramach sesji użytkownika. Przy wylogowaniu aplikacja usuwa dane sesji z pamięci podręcznej.
- Pierwsze pobranie pokazuje animowany szkielet pulpitu lub biblioteki i pulsujący znak pixto. Przy szybkim lokalnym pobraniu ten stan może być widoczny tylko przez chwilę.
- Przycisk odświeżenia w górnym pasku ponawia pobranie; podczas odświeżania pozostają widoczne poprzednie dane, a pasek postępu i obracająca się ikona pokazują aktywność.
- Błąd pierwszego pobrania ma przycisk ponowienia. Błąd odświeżenia zachowuje dane i wyświetla komunikat. Anulowanie korzysta z `AbortSignal`, a preferencja `prefers-reduced-motion` wyłącza animacje.

Implementacja pobierania opiera się na [oficjalnej dokumentacji TanStack Query](https://tanstack.com/query/latest/docs/framework/react/reference/functions/useQuery).

## Etap 03 — hierarchia i czytelność

- Cztery karty podsumowania prowadzą do harmonogramu, urządzeń, playlist i biblioteki. Pulpit udostępnia też kolejność i czasy emisji pozycji playlisty oraz szczegóły czterech ostatnio dodanych plików.
- Uproszczona biblioteka: wspólny pasek filtrów i wyszukiwania, liczby materiałów wyliczane z danych i widoczne nazwy plików.
- Na telefonach panel nawigacji jest zwijany, sekcje układają się pionowo, a małe ekrany otrzymują pojedynczą kolumnę biblioteki. Animacje uwzględniają preferencję ograniczenia ruchu.

## Kolejne etapy

Każdy etap powinien stanowić osobną, spójną zmianę możliwą do przeglądu i osobny commit:

1. **Gotowe:** konfiguracja i pierwsza wersja responsywnego interfejsu.
2. **Gotowe:** biblioteka z logowaniem, listą materiałów, przesyłaniem i usuwaniem plików przez API.
3. **Gotowe:** edytor playlist z wyborem materiałów, ustalaniem kolejności i czasów emisji oraz zapisem w API.
4. **Gotowe:** harmonogram z przypisaniem playlist do urządzeń i określaniem terminów emisji.
5. **Gotowe:** pulpit korzystający z danych API i sygnałów Raspberry Pi.
6. Testy integracyjne i obsługa błędów/synchronizacji; odtwarzanie offline po stronie agenta Raspberry Pi.

Monitorowanie urządzeń, zdalne sterowanie i zarządzanie wieloma ekranami są rozszerzeniami z dokumentu projektowego. Nie są częścią pierwszego etapu. Backend (C#, ASP.NET Core, PostgreSQL) i agent (Python, mpv, SQLite) będą rozwijane niezależnie przez zespół.

Proponowany commit pierwszego etapu: `feat(frontend): add responsive dashboard and media library prototype`.

Konfigurację Vite i shadcn/ui oparto na oficjalnych instrukcjach: [Vite](https://vite.dev/guide/) i [shadcn/ui dla Vite](https://ui.shadcn.com/docs/installation/vite).
