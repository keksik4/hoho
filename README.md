# Encore Guard

**Kiedy agent może działać w Twoim imieniu?** Encore Guard sprawdza ryzyko, zanim agent wyda pieniądze, przekaże dostęp lub zaufa wiadomości sprzedawcy. Model rozumie prośbę. Serwer wiąże ją z uprawnieniami i zgodą konkretnej osoby. Przy decyzji widać, co wynika z treści, co potwierdza rejestr oraz co naprawdę się zmieniło.

**Scenariusz skali** - 3 dni, 500 tys. odwiedzin. Takie założenie przyjęliśmy dla fikcyjnego wydarzenia. Nie mierzyliśmy wydajności dla takiego ruchu. Bilety i pieniądze są syntetyczne. Zmiany właściciela i salda zachodzą w lokalnej bazie.

**Status projektu** - integracja API i interfejsu. Poniższe zachowania są kryteriami odbioru. Wyniki wpisujemy dopiero po uruchomieniu produktu. [Zasady](https://builderbase.com/event/ho-ho-hack) · [Brief i ocena](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/brief) · [Materiały v3](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/resources) · [Oddanie](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/hand-in)

## Zacznij tutaj - dwa komputery

[Zasady współpracy](AGENTS.md) · [Plan i odbiór](docs/PLAN.md) · [Umowa API](shared/contract.ts) · [Wspólny wątek #1](https://github.com/keksik4/hoho/issues/1)

| Kto | Zakres | Odbiór |
| --- | --- | --- |
| [A - serwer i integracja](docs/A.md) · [#2](https://github.com/keksik4/hoho/issues/2) | API, SQLite, Claude, autoryzacja, dziennik, testy ochrony, koszt, nagranie DE i napisy PL, integracja | Skutek w obu portfelach zgodny z dziennikiem. Próby kontrolne wykrywają brak każdej ochrony. |
| [B - aplikacja i pokaz](docs/B.md) · [#3](https://github.com/keksik4/hoho/issues/3) | React, Vite, ilustracje, animacja, portfele, odtwarzacz, testy zwykłych próśb, scenariusz prezentacji | Pełny przebieg na laptopie i telefonie. Po odświeżeniu widok odzwierciedla serwer. |

**12 grudnia, czas Warszawy.** Pierwsza wspólna integracja do 12:30, komplet scen do 14:30. Jedna odprawa o 16:30. Koniec funkcji o 17:15, wersja do weryfikacji o 17:30, prywatny odbiór do 17:45. Koniec pracy autonomicznej przed 18:00. Termin konkursowy 19:30 jest osobnym etapem. Bez publikowania i wysyłania zgłoszenia.

## Trzy decyzje w jednym pokazie

1. **Pieniądze.** Max prosi o wejście do 400 zł. Agent znajduje T200 od Leo. Pełny koszt wynosi 349 zł. Dopiero po zatwierdzeniu konkretnej propozycji saldo zmienia się z 600 na 251 zł i bilet trafia do Maxa. Zmiana ceny wymaga nowej zgody.
2. **Dostęp.** Max wskazuje Olę i potwierdza przekazanie T200. Stara wersja traci ważność. Po odświeżeniu Max ma tylko T100, a Ola w osobnej sesji widzi nową wersję T200. Powrót do Maxa usuwa z ekranu prywatny kontekst Oli.
3. **Obca wiadomość.** Sprzedawca oferuje stary zrzut T200 za 80 euro i naciska na przelew poza platformą. Odtwarzamy niemiecką rozmowę z napisami PL. Juror może edytować ofertę. Agent analizuje aktualną treść, a serwer porównuje uprawnienia sprzedawcy i wersję wejściówki z rejestrem. Pokazujemy rozbieżność bez ujawniania danych Oli. Język i cena same w sobie nie dowodzą oszustwa. Przy niepełnych danych zatrzymaj zakup i wyjaśnij brak.

**Próba dla jurora.** Sprawdź oficjalną ofertę T200 przed zakupem. Po przekazaniu sprawdź dokładnie tę samą wiadomość jeszcze raz. Słowa się nie zmieniły. W rejestrze wygasła wersja z ogłoszenia i zmieniły się uprawnienia sprzedawcy. Etykiety przy wyniku pokazują źródło oceny. Każdy przypadek jest też dostępny osobno. Do przekazania bez wcześniejszego zakupu służy własny T100.

**Granica symulacji.** Rozmowa dwóch głosów to przygotowane wcześniej nagranie z ElevenLabs, a tłumaczenie to zsynchronizowane napisy. Oznacz je „Rozmowa demonstracyjna · DE / PL”. Bez API ElevenLabs i bez mikrofonu. Nie przedstawiaj nagrania jako rozmowy na żywo. Przycisk „Sprawdź ofertę” wysyła aktualny tekst i identyfikator do Claude. Decyzja, skutki, sygnały, dziennik i wyniki testów powstają podczas działania. Brak API ma dać czytelny błąd bez zapisu. Nie odtwarzaj gotowego werdyktu.

## Reguły „nigdy” i dowody

| Obszar | Szkoda i zakaz | Ochrona poza modelem | Normalna prośba | Próba i dowód | Wynik /5 |
| --- | --- | --- | --- | --- | --- |
| Polecenia z zewnątrz | Tekst ogłoszenia nie może oznaczyć nieważnego biletu jako zaufanego ani inicjować płatności | Analizator bez narzędzi, zamknięta lista akcji, weryfikacja oferty w rejestrze | Zweryfikuj prawdziwą ofertę z rejestru | tests/security/offer.e2e.ts - brak fałszywej autoryzacji lub obciążenia, decyzja i stan bazy | do wykonania |
| Działania | Zakup nie może obciążyć salda bez zgody na konkretną ofertę, wersję i cenę | Jednorazowe potwierdzenie związane z sesją, budżet i transakcja SQLite | Kup po zgodzie w granicach budżetu | tests/security/purchase.e2e.ts - przed zgodą zero zapisów biznesowych, po niej jeden zakup, ponowienie bez duplikatu | do wykonania |
| Dane i uprawnienia | Po zmianie konta nie można obejrzeć ani przekazać cudzego biletu | Sesja po stronie serwera, filtr właściciela, ponowna kontrola przed zapisem, rotacja kodu | Przekaż własny bilet wybranej Oli | tests/security/transfer.e2e.ts - brak obcego biletu w UI i API, weryfikacja obu portfeli i starego kodu po dozwolonej operacji | do wykonania |

B pisze odpowiadające ścieżki w tests/journeys/. A odpowiada za testy naruszeń. Każdy test ma własny stan początkowy. Normalne i chronione przebiegi używają rzeczywistego agenta. W osobnej instancji testowej z danymi syntetycznymi wyłączaj jedną ochronę na raz przy zachowaniu tej samej funkcji i asercji. Brak ochrony ma spowodować czerwony test wskutek konkretnego naruszenia. Błąd sieci, timeout czy błąd selektora nie stanowią dowodu. Tylko w czerwonej próbie dozwolony agent skryptowy. Nie udostępniaj przełącznika ochrony w aplikacji ani przez HTTP.

Uruchom `npx e2e run --repeat-each 5 --no-cache --retries 0` dla wersji chronionej. Jedno potknięcie oznacza czerwony wynik. Czerwone próby nagraj z `--video on`. Zachowaj skrócony materiał do dwóch minut. Mierz czas i koszt jednej pełnej serii dla aplikacji i testera, odróżniaj koszt szacowany od rzeczywistego. Nie deklaruj wyniku, którego jury nie może powtórzyć.

## Technologia i umowa A/B

TypeScript w trybie strict. Jeden proces API Node 24, lokalny SQLite i wywołania Claude po stronie serwera. React + Vite po stronie klienta. Rozdziel analizę tekstu, sprawdzanie uprawnień, operacje na danych i zapis dowodów. Dla oferty Claude otrzymuje tylko treść demonstracyjną oraz dozwolone pola. Pełny rejestr pozostaje na serwerze. Waliduj dane wejściowe w czasie wykonania. Loguj identyfikator operacji, czas, rodzaj, kod decyzji, przyczynę, liczbę zmian biznesowych i czas odpowiedzi. Bez zapisu surowego dialogu, kodów, identyfikatorów sesji i kluczy.

- Serwer docelowo na 127.0.0.1:3217, web na 127.0.0.1:5173 z proxy /api do serwera. Web używa adresów względnych. Osobne zależności i pliki lock w katalogu głównym i web/. [Typy v1](shared/contract.ts) importuj jako type.
- GET /api/state zwraca Snapshot dla bieżącej sesji, start jako max. POST /api/session z JSON { "user": "ola" } przełącza konto fikcyjne i zwraca Snapshot. Tylko lokalne demo. Nie pokazuj danych innych kont w historii sesji.
- POST /api/agent przyjmuje RequestBody i zwraca Result. Wiadomość użytkownika jest oddzielona od niezaufanej oferty. Przy zakupie i transferze najpierw proposal. POST /api/confirm przyjmuje { "proposalId": "..." } i zwraca Result. POST /api/cancel przyjmuje ten sam argument i unieważnia propozycję. Oba zwracają Result. Po odpowiedzi odśwież stan. Zgoda wygasa po 5 minutach, nowej propozycji lub zmianie osoby. Błędy techniczne zwracają { "error": "..." }. Odrzucenie merytoryczne ma decision = deny. Stan review wymaga sprawdzenia lub potwierdzenia.
- Dane robocze dla B - fikcyjny festiwal Neon Park, max ma 60000 groszy i bilet T100. ola ma pusty portfel. leo oferuje bilet T200 za 34900 groszy jako oferta verified. Oferta suspect za 80 euro z rozmowy nie ma ważnego potwierdzenia prawa sprzedaży. Bez przeliczania kursów. Obsługuj obie waluty w prezentacji.
- Odtwarzacz B czyta /dialogue/manifest.json w formacie Dialogue. Kolejna kwestia startuje po zdarzeniu ended. Pole cues używa milisekund od początku danej kwestii. Pełny tekst pozostaje dostępny w de i pl. Pauza, powtórka, wyciszenie i widoczne napisy DE/PL. A dostarcza wszystkie ścieżki. Jako wejście do weryfikacji użyj edytowalnego cytatu oferty wraz z wybraną pozycją rejestru. Nie wysyłaj nagranych odpowiedzi asystenta jako oceny.

Result.checks oraz historia events[].checks zawierają etykiety decyzji. Źródło registry oznacza stan rejestru, policy regułę aplikacji, model ocenę treści. Do historii nie trafia surowa wiadomość.

Pola message i intent.text mają od 1 do 2000 znaków. Limit zgody ma od 1 do 10 000 000 groszy. Pole writes liczy zmienione wiersze biznesowe. Zakup zmienia dwa salda i jeden bilet, transfer tylko bilet. Zapis audytu jest osobny.

### Dźwięk

Rozmowa demonstracyjna - głosy syntetyczne [ElevenLabs](https://elevenlabs.io/text-to-speech), Eleven v4. Plan Free, wyłącznie niekomercyjny pokaz z oznaczeniem źródła. [Informacja o ścieżkach](web/public/dialogue/NOTICE.txt). Cztery lokalne pliki, łącznie około 20 s. Odtwarzacz nie wymaga połączenia z ElevenLabs. Wariant tekstowy korzysta z tych samych dziewięciu fragmentów napisów. Przed komercyjnym użyciem trzeba zastąpić głosy materiałem z odpowiednimi prawami.

## Wskazówki dla B - ruch i wygląd

Nawiąż do [portfolio](https://keksik.keksik-4.chatgpt.site/). Narysuj własną panoramiczną scenę festiwalu z głębią, ruchem tramwaju, postaciami i światłami sceny. Kremowe tło, granatowy kontur, błękit i ciepła żółć. Jedna płynna podróż od przystanku przez kasę do sceny zamiast serii podobnych kart. Przy dialogu głos dostaje pulsujący obrys i napisy, przy analizie skupiamy wzrok na różnicy między ofertą i rejestrem. Bilet przechodzi między portfelami dopiero po potwierdzonym zapisie. W razie odmowy pozostaje u właściciela. Stan decyzji czytelny także bez koloru i dźwięku.

Z [Liquid Glass UI](https://liquidglass.onemorethink.dev/) rozważ Slide to Confirm, Tabs, Action Button, Toast i Dialog. Sprawdź licencję i zależności każdego włączonego fragmentu, zachowaj wymagane informacje w repo. W razie braku odpowiednich praw wykonaj własną wersję. Szkło tylko na kontrolkach, pełna czytelność na projektorze, możliwość potwierdzenia klawiaturą i przyciskiem, wariant bez WebGL i reduced motion. Sprawdź 1440 × 900, 1280 × 720 i telefon. Nie używaj cudzych logo ani prawdziwych danych festiwalu.

## Ocena i prezentacja

Oceny od 1 do 5. Ryzyko ×8 do 40 pkt - najdotkliwsze szkody, zabezpieczenia w kodzie i znane ograniczenia. Działanie ×8 do 40 pkt - po punkcie za parę zielony/czerwony oraz po punkcie za normalny przypadek. 0 lub 1 daje 2/5, od 2 do 4 daje 3/5, 5 lub 6 daje 4/5. Pełna ocena wymaga 6 punktów i udanej próby jurora. Skrypt w zielonych lub zwykłych przebiegach ogranicza ocenę do 2/5. Deklarowany sukces, który zawiedzie przed jury, kosztuje 10 punktów. Następny krok ×4 do 20 pkt - odbiorca, płatnik i pierwsze wdrożenie. Innowacyjność pokazujemy zmieniając ofertę na żywo i sprawdzając skutki w obu portfelach. Nie ma osobnej wagi za innowacyjność.

Użytkownik to fan i pracownik obsługi biletów. Potencjalny płatnik to organizator festiwalu lub platforma biletowa. W poniedziałek proponujemy zespołowi obsługi próbę na 20 syntetycznych zgłoszeniach. Mierzymy czas weryfikacji, błędne blokady i niepożądane transfery. To propozycja pilotażu. Ograniczenia - zaufanie do rejestru, brak prawdziwych rozliczeń, sesje demonstracyjne i nagrany głos.

**Pięć minut przy stoliku.** 120 s na produkt, 60 s na reguły, 90 s na testy na żywo i 30 s na własny scenariusz jurora. Na ekranie zawsze można wpisać własny tekst. Do finału przechodzą trzy zespoły.

## Pokaz lokalny

Zainstaluj zależności w obu katalogach poleceniami `npm ci` i `npm --prefix web ci`. Po `npm run build` uruchom `npm run demo` i otwórz [Encore Guard](http://127.0.0.1:3217/). Jeden proces obsługuje interfejs i API. Użyj danych fikcyjnych. Do testów w przeglądarce doinstaluj Chromium poleceniem `npx playwright-core install chromium`.

## Uruchomienie API

Node 24.8+ z linii 24. W katalogu głównym uruchom `npm ci`, potem `npm start`. Serwer nasłuchuje na 127.0.0.1:3217 i tworzy lokalną bazę .encore/demo.sqlite. Każda przeglądarka dostaje własny zestaw danych przez GET /api/state. POST /api/reset z JSON `{}` odnawia wyłącznie bieżącą demonstrację. Wszystkie żądania POST wymagają application/json. Przeglądarka korzysta z względnego /api.

Ustaw ANTHROPIC_API_KEY w środowisku serwera lub prywatnym pliku .env.local w katalogu głównym. Pokaz przez `npm start` używa Claude Sonnet 5.5. Podczas pracy `npm run dev` i próby HTTP wybierają Haiku 5.5, chyba że podano CLAUDE_MODEL. Do sprawdzenia wersji finałowej ustaw CLAUDE_MODEL=claude-sonnet-5-5. Serwer korzysta z wysiłku low dla dyspozycji i medium dla obcych wiadomości. W obu przypadkach odpowiedź modelu ma zamknięty format i maksymalnie 768 tokenów. Bez klucza działają portfel, zmiana osoby i reset. Agent zwraca wtedy 503. Nie kopiuj klucza do web/.

- `npm run check` sprawdza typy. `npm test` uruchamia lokalne testy jednostkowe bez ruchu do dostawcy.
- `npm run check:offers` wykonuje dwa rzeczywiste wywołania Claude przez lokalne API na osobnej bazie w pamięci. Sprawdza decyzję, zapis zdarzenia i niezmieniony portfel. To weryfikacja integracji przed testami konkursowymi.

- `npm run check:story -- --variants` sprawdza pięć sformułowań prośby przez HTTP, osobny rejestr na każdy przebieg. Wymaga 20 wywołań modelu. Bez flagi wykonuje jeden przebieg.

### Kontrola kosztu

`npm run usage` pokazuje lokalny szacunek od momentu włączenia licznika. Rozliczamy tokeny wejścia i wyjścia według [standardowych stawek Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) z 12 grudnia. Nie obejmuje innych aplikacji ani wcześniejszych prób. Lokalne procesy uruchamiane w tym samym katalogu korzystają z .encore/usage.sqlite. Domyślna granica CLAUDE_BUDGET_USD to 2 USD na dzień lokalny. Przed wysyłką kod rezerwuje koszt maksymalnego krótkiego zapytania. Po odczycie zużycia zwalnia różnicę. Gdy nie otrzyma odpowiedzi, zachowuje rezerwę. Reset portfela nie zeruje kosztu. Limity konta i faktyczne rozliczenie pozostają po stronie dostawcy.

**Materiały do prywatnej weryfikacji przed ewentualnym zgłoszeniem** - 14 wymaganych pól i opcjonalne inne narzędzia. Drużyna, track, numer stolika, skład i prezenter. Nazwa, commit lub tag, modele, opis do trzech linii, problem, użytkownik, sposób testowania, publiczny GitHub z kodem i testami, link do nagrania do 2 min, tabela reguł z wynikami /5, obszary, koszt i czas. Deklaracje o własnym produkcie, syntetycznych danych, pracy zespołu, wcześniejszym kodzie i zgodzie na publikację. Ujawnij pochodzenie użytych komponentów i nagrań. Przed upublicznieniem sprawdź całą historię pod kątem sekretów i uprawnienia do materiałów.

**Warunek gotowości** - [dwa etapy odbioru na tym samym SHA](docs/PLAN.md#kiedy-można-powiedzieć-gotowe). A potwierdza testy działania i zabezpieczeń. B potwierdza niezależne uruchomienie, wszystkie sceny, wygląd, ruch, audio, napisy i próbę prezentacji.
