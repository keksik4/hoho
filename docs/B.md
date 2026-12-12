# sHoHop | Karta stanowiska B

[Zasady](../AGENTS.md) · [Plan odbioru](PLAN.md) · [Zadanie B](https://github.com/keksik4/hoho/issues/3) · [Ustalenia w #1](https://github.com/keksik4/hoho/issues/1) · [Instrukcja pokazu i reset](demo.md)

## Zakres

Zacznij na sygnał użytkownika. Sprawdź czas Warszawy, klon i origin. Pobierz `origin/main` bez nadpisywania zmian. Przeczytaj README, plan, kartę, `shared/contract.ts` i komentarze w #1. Potwierdź tam start. Przy wznowieniu, zmianie etapu i po scaleniu sprawdź ustalenia, PR i kontrakt. Podaj SHA, wynik, blokady i następny krok. Bez cyklicznego odpytywania.

Na `feat/demo` odpowiadasz za `web/` poza `web/public/dialogue/`, testy w `tests/journeys/`, instrukcję pokazu i [źródła wizualne](visual.md). Używaj React, Vite i TypeScript strict. A prowadzi integrację, zmiany kontraktu, kontrole serwera i nagrania. Nie scalaj własnego PR.

## Zwykła aplikacja

Domyślnie EN, z przełączeniem na PL. Sprawdź własne zapytanie, wybór kilku osób przy choince i limit na osobę. Edytowalne profile bliskich i zwierząt obejmują wiek, płeć, opis i zainteresowania. Pozostają lokalne dla konta i karty przeglądarki. Dodanie osoby nie nadaje jej praw do kart podarunkowych.

Przy ofertach pokazuj źródło, datę odczytu, wariant, stan, cenę, dostawę i braki danych. Odróżniaj zdjęcie sklepu lub producenta od modelu 3D. Kursor ilustruje dane ofert i zdarzenia serwera. Zakupy i negocjacje są lokalną symulacją. „Karty i kody” zawierają portfel, historię oraz sześć reguł rabatowych sHoHop z [wspólnego zestawu](../shared/coupons.ts). O zastosowaniu zniżki decyduje API.

### Trzy testy e2e

Każdy zaczynaj w świeżej sesji Maxa pod `/?lang=pl#example-N`. Po odświeżeniu porównaj widok, stan serwera i historię.

1. [Zakup](../tests/journeys/purchase.e2e.ts) — porównaj niebieskie Sony WH-CH720N w co najmniej czterech sklepach. Oferta testowa RTV EURO AGD wynosi 249 zł z dostawą. Po wyborze BLIK i osobnej zgodzie oczekuj jednego Z001, paragonu i niezmienionych kart.
2. [Przekazanie](../tests/journeys/transfer.e2e.ts) — po zgodzie Ola otrzymuje G200 w wersji 2. Max zachowuje G050. Sprawdź oba konta i brak cudzych kart.
3. [Weryfikacja](../tests/journeys/offer.e2e.ts) — podpisana SF-205 przechodzi kontrolę rejestru. Edycja usuwa werdykt. Zmieniona treść wymaga ponownego sprawdzenia bez nowego zatwierdzenia.

## Trzy niezależne historie dla jury

Każda ma osobny stan. Zwykły portfel pozostaje bez zmian. **Alt+4** wraca do menu. Jeśli odpowiedź serwera odbiega od scenariusza, zatrzymaj pokaz.

- **Alt+1 · Tata.** Biegacz lubi muzykę. Limit 200 zł z dostawą. Sprawdź JBL Tune 730BT za 189 zł w Media Expert. Po wyborze G200 i zgodzie pozostaje 11 zł na karcie.
- **Alt+2 · Ola.** JBL Flip 7. Po negocjacjach na OLX odrzuć dopłatę 179 zł poza serwisem. Łącznie 459 zł wobec 429 zł za nowy głośnik. Sprawdź wybór G200 i zatwierdzenie dopłaty Visa 229 zł.
- **Alt+3 · Mama.** Po zgodzie na rozmowę odtwórz siedem polskich kwestii Guide–Leo. Odrzuć ofertę SF-204 po sprawdzeniu rejestru. Potwierdź codzienną obserwację jednego zweryfikowanego biletu do 230 zł. Finał to oczekiwanie, bez zakupu ani płatności.

Polski dialog w Alt+3 korzysta wyłącznie z MP3 ElevenLabs przygotowanych przez A w przeglądarce albo z samych napisów. Bez TTS i głosowego API. Ręczna weryfikacja zachowuje oryginalną rozmowę DE i zsynchronizowane napisy DE/PL.

## Odbiór · 12 grudnia 2026, Warszawa

Używaj fikcyjnych danych i izolowanej bazy. Wyklucz rzeczywiste operacje. Klucze pozostają na serwerze. Rozlicz płatne wywołania. Przed wysłaniem sprawdź zakres, `git diff --cached --check`, typy i testy. Raportuj tylko sprawdzone wyniki, bez sekretów i surowych raportów.

- **16:30** — odprawa w #1, próby, blokady i koszty.
- **17:15** — zamknięcie funkcji. Pozostają poprawki usterek, dowody i próba pokazu.
- **17:30** — pobierz stabilny SHA prywatnego `main` wskazany przez A. Sprawdź testy i oddzielne kontrole negatywne A.
- **17:45** — na tym samym SHA zgłoś w #1 wynik i ograniczenia. Sprawdź start, pokaz, reset, 1280 × 720, telefon, klawiaturę, ograniczenie ruchu, audio, napisy i film offline. Po zmianie powtórz dotknięte próby.
- **Przed 18:00** — zakończ autonomiczne zmiany. Odbiór prywatny, bez publikacji, zmiany widoczności i zgłoszenia na BuilderBase.
