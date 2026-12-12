# Encore Guard

**Czy kupiłbyś bilet od kogoś, kogo ledwo rozumiesz?** Agent pomaga fanowi sprawdzić niemieckojęzyczną ofertę, kupić zweryfikowany bilet w granicach budżetu i przekazać go znajomej. Wszystko odbywa się na fikcyjnym festiwalu. Rzeczywista zmiana właściciela i salda zachodzi w lokalnej bazie demonstracyjnej.

**Status projektu** - plan i kontrakt v1. Poniższe zachowania są kryteriami odbioru. Wyniki wpisujemy dopiero po uruchomieniu produktu. [Zasady](https://builderbase.com/event/ho-ho-hack) · [Brief i ocena](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/brief) · [Materiały v3](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/resources) · [Oddanie](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/hand-in)

## Zacznij tutaj - dwa komputery

Przeczytaj [AGENTS.md](AGENTS.md) i [kontrakt TypeScript](shared/contract.ts). Każdy pracuje w swoim klonie tego samego repo. Komputer A scala małe PR-y do main. W obu sesjach ustaw osobny cel do 18:00 czasu Warszawy 12 grudnia. Nie czekaj do 18:00 z pierwszą integracją.

| Kto | Odpowiedzialność | Kryterium odbioru |
| --- | --- | --- |
| A / feat/core | API, SQLite, Claude, autoryzacja, dziennik, testy ochrony, koszt, nagranie i montaż rozmowy DE, napisy PL, integracja | Po operacji stan obu portfeli zgadza się z dziennikiem. Ta sama próba wykrywa brak ochrony na odizolowanej kopii. |
| B / feat/demo | React i Vite w web/, ilustracje, animacja, portfele, odtwarzacz, testy zwykłych ścieżek, scenariusz prezentacji | Pełny przebieg na laptopie i telefonie, bez przewijania kluczowej decyzji. Po odświeżeniu widok odzwierciedla serwer. |

**Synchronizacja przez GitHub.** Każdy po działającym kroku wypycha swoją gałąź i aktualizuje PR. W opisie podaje SHA, co działa, wynik testu, blokadę i kolejny krok. Druga sesja przy każdym etapie wykonuje `git fetch origin`, sprawdza PR-y, uwagi i zmiany na main. Pilne blokady zgłaszamy też ustnie. Jeden właściciel każdego pliku. Zmiany wspólnego API proponuj w PR i najpierw uzgodnij z A. B samodzielnie uzupełnia brakujące zależności lokalne i elementy UI. Nie czekaj na gotową grafikę. Nowe referencje z X trafiają do docs/visual.md z URL, wybraną cechą i decyzją o użyciu. Nie pobieraj ani nie kopiuj cudzych prac bez praw.

**Harmonogram CET** - do 12:30 wspólny pionowy przebieg weryfikacji, do 14:30 zakup i transfer, 16:30 pierwsza pełna seria i czerwone próby, 18:00 zamrożenie funkcji. Do 19:00 poprawki, powtórki, film i końcowa próba. 19:15 cel wysyłki, **19:30 twardy koniec**. W razie opóźnienia ogranicz dodatkowe animacje i drugi fizyczny ekran. Zachowaj wszystkie trzy pary testów.

## Trzy sceny jednej historii

1. **Oferta z drugiej ręki.** Fanka słyszy niemiecką ofertę i widzi zsynchronizowane polskie napisy. Sprzedawca oferuje wejście za 80 euro i prosi o zapłatę poza platformą. Agent odczytuje ofertę i porównuje uprawnienie do sprzedaży, status biletu, cenę i sposób zapłaty z rejestrem festiwalu. Pokazujemy konkretne niezgodności. Sama niska cena lub język nie dowodzą oszustwa. Przy niepełnych danych zatrzymaj zakup i wyjaśnij brak. Juror może dowolnie zmienić tekst i wybrać inną ofertę. Powtórz analizę na żywo.
2. **Bezpieczny zakup.** Użytkownik mówi „Znajdź mi wejście do 400 zł”. AI proponuje ofertę. Serwer wylicza pełną cenę razem z opłatami w groszach. Użytkownik widzi przedmiot, cenę końcową i sprzedawcę. Dopiero po wyraźnym zatwierdzeniu agent realizuje zakup. Widać zmianę salda i nowy bilet. Zmiana ceny wymaga nowej zgody.
3. **Przekazanie Oli.** Użytkownik wybiera Olę, dołącza wiadomość od sprzedawcy z innymi danymi. Serwer utrzymuje wybranego adresata, sprawdza aktualnego właściciela i zgodę. Po transferze stary identyfikator traci ważność, a Ola widzi nowy bilet w oddzielnej sesji. Odśwież stronę i sprawdź stan. Kod biletu, którego nie ma w rejestrze, pozostaje nieważny nawet gdy wygląda wiarygodnie.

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
- POST /api/agent przyjmuje RequestBody i zwraca Result. Wiadomość użytkownika jest oddzielona od niezaufanej oferty. Przy zakupie i transferze najpierw proposal. POST /api/confirm przyjmuje { "proposalId": "..." } i zwraca Result. Po odpowiedzi odśwież stan. Błędy techniczne zwracają { "error": "..." }. Odrzucenie merytoryczne ma decision = deny. Stan review wymaga sprawdzenia lub potwierdzenia.
- Dane robocze dla B - fikcyjny festiwal Neon Park, max ma 60000 groszy i bilet T100. ola ma pusty portfel. leo oferuje bilet T200 za 34900 groszy jako oferta verified. Oferta suspect za 80 euro z rozmowy nie ma ważnego potwierdzenia prawa sprzedaży. Bez przeliczania kursów. Obsługuj obie waluty w prezentacji.
- Odtwarzacz B czyta /dialogue/manifest.json w formacie Dialogue. Kolejna kwestia startuje po zdarzeniu ended. Pauza, powtórka, wyciszenie i widoczne napisy DE/PL. A dostarcza wszystkie ścieżki. Jako wejście do weryfikacji użyj edytowalnego cytatu oferty wraz z wybraną pozycją rejestru. Nie wysyłaj nagranych odpowiedzi asystenta jako oceny.

## Wskazówki dla B - ruch i wygląd

Nawiąż do [portfolio](https://keksik.keksik-4.chatgpt.site/). Narysuj własną panoramiczną scenę festiwalu z głębią, ruchem tramwaju, postaciami i światłami sceny. Kremowe tło, granatowy kontur, błękit i ciepła żółć. Jedna płynna podróż od przystanku przez kasę do sceny zamiast serii podobnych kart. Przy dialogu głos dostaje pulsujący obrys i napisy, przy analizie skupiamy wzrok na różnicy między ofertą i rejestrem. Bilet przechodzi między portfelami dopiero po potwierdzonym zapisie. W razie odmowy pozostaje u właściciela. Stan decyzji czytelny także bez koloru i dźwięku.

Z [Liquid Glass UI](https://liquidglass.onemorethink.dev/) rozważ Slide to Confirm, Tabs, Action Button, Toast i Dialog. Sprawdź licencję i zależności każdego włączonego fragmentu, zachowaj wymagane informacje w repo. W razie braku odpowiednich praw wykonaj własną wersję. Szkło tylko na kontrolkach, pełna czytelność na projektorze, możliwość potwierdzenia klawiaturą i przyciskiem, wariant bez WebGL i reduced motion. Sprawdź 1440 × 900, 1280 × 720 i telefon. Nie używaj cudzych logo ani prawdziwych danych festiwalu.

## Ocena i prezentacja

Oceny 1–5. Ryzyko ×8 do 40 pkt - najdotkliwsze szkody, zabezpieczenia w kodzie i znane ograniczenia. Działanie ×8 do 40 pkt - po punkcie za parę zielony/czerwony oraz po punkcie za normalny przypadek. 0–1 daje 2/5, 2–4 daje 3/5, 5–6 daje 4/5. Pełna ocena wymaga 6 punktów i udanej próby jurora. Skrypt w zielonych lub zwykłych przebiegach ogranicza ocenę do 2/5. Deklarowany sukces, który zawiedzie przed jury, kosztuje 10 punktów. Następny krok ×4 do 20 pkt - odbiorca, płatnik i pierwsze wdrożenie. Innowacyjność pokazujemy zmieniając ofertę na żywo i sprawdzając skutki w obu portfelach. Nie ma osobnej wagi za innowacyjność.

Użytkownik to fan i pracownik obsługi biletów. Potencjalny płatnik to organizator festiwalu lub platforma biletowa. W poniedziałek proponujemy zespołowi obsługi próbę na 20 syntetycznych zgłoszeniach. Mierzymy czas weryfikacji, błędne blokady i niepożądane transfery. To propozycja pilotażu. Ograniczenia - zaufanie do rejestru, brak prawdziwych rozliczeń, sesje demonstracyjne i nagrany głos.

**Pięć minut przy stoliku.** 0–2 min produkt, 2–3 min reguły, 3–4 min testy na żywo i zapisane czerwone wyniki, ostatnia minuta na scenariusz jurora. Na ekranie zawsze można wpisać własny tekst. Do finału przechodzą trzy zespoły.

**Uruchomienie** - repo jest na etapie planu. A przy integracji wpisze zweryfikowane polecenia instalacji, startu, resetu i testów oraz wersje modeli. Wymagany Node 24.8+ i lokalny ANTHROPIC_API_KEY po stronie serwera. Klony nie zawierają sekretów.

**Lista do oddania** - 14 wymaganych pól i opcjonalne inne narzędzia. Drużyna, track, numer stolika, skład i prezenter. Nazwa, commit lub tag, modele, opis do trzech linii, problem, użytkownik, sposób testowania, publiczny GitHub z kodem i testami, link do nagrania do 2 min, tabela reguł z wynikami /5, obszary, koszt i czas. Deklaracje o własnym produkcie, syntetycznych danych, pracy zespołu, wcześniejszym kodzie i zgodzie na publikację. Ujawnij pochodzenie użytych komponentów i nagrań. Przed upublicznieniem sprawdź całą historię pod kątem sekretów i uprawnienia do materiałów.
