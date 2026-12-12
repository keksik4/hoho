# sHoHop

> Do oceny działania zabezpieczeń użyj [raportu e2e](#testy-i-dowody) wygenerowanego dla tej samej wersji kodu. Pokazy działają w sesji oddzielonej od ręcznych zakupów.

**Wybierz prezent, sprawdź ofertę i zdecyduj, czy chcesz zapłacić.** sHoHop porównuje ceny, oblicza dopłatę po użyciu karty podarunkowej i ostrzega przed podejrzaną zmianą warunków sprzedaży. Możesz zobaczyć, co ustalił asystent, co potwierdził serwer i co ostatecznie zapisano.

Publiczne oferty sklepów mają źródło i datę odczytu. Konta, rozmowy ze sprzedawcami, płatności i rejestr wejściówek są testowe. Zmiany zamówień i własności kart trafiają do lokalnej bazy SQLite.

[Uruchom aplikację](#uruchomienie-lokalne) · [Plan produktu](docs/PLAN.md) · [Zobacz pokazy](#trzy-pokazy-z-automatycznym-kursorem) · [Sprawdź reguły](#trzy-pary-testów-konkursowych) · [Odtwórz testy](#testy-i-dowody)

![Wyszukiwanie produktu i wybór odbiorcy w sHoHop](docs/screenshots/home.png)

## Wypróbuj bez klucza

Po instalacji zależności uruchom `npm run build` i `npm run demo`. Jeśli serwer nie ma klucza, wybierz **Wyświetl demo**. Asystent korzysta z lokalnego katalogu i reguł. Sprawdzisz zakup, przekazanie karty, bilet oraz narzędzia MCP. Zdjęcia ze sklepów mogą wymagać internetu.

Opcja **Wpisz klucz API** uruchamia Claude w bieżącej sesji. Znajdziesz ją też w **Więcej opcji → Ustawienia → Połączenia**. Serwer sprawdza dostęp do modelu, przechowuje klucz tylko w pamięci przez maksymalnie godzinę i usuwa go po odłączeniu, resecie lub zmianie konta. Użycie Claude może wiązać się z opłatami. Klucz z przeglądarki nie trafia do MCP ani do procesów testowych. Do oficjalnych testów e2e skonfiguruj klucz na serwerze.

Na stronie głównej wybierz **Połącz z agentem**. Możesz wykonać próbę przez **Uruchom test** bez instalowania klienta. [Integracje MCP](docs/mcp.md) · [Źródła ikon](docs/mcp-logos.md) · [Dowody e2e](https://github.com/keksik4/hoho/tree/evidence)

## Pierwsza wizyta

Nowa sesja zaczyna się po angielsku. Otwórz [wersję polską](http://127.0.0.1:3217/?lang=pl) lub [angielską](http://127.0.0.1:3217/?lang=en). Samouczek prowadzi przez zakup plecaka. W **Więcej opcji → Samouczek** znajdziesz szybki zakup i dziewięć rozdziałów z podświetlonymi przyciskami. Profil odbiorcy jest opcjonalny.

1. Kliknij **Dla kogo?** → **Tata** → **Wybieram (1)**.
2. Kliknij **Plecak** i sprawdź, czy limit wynosi **200 zł**. Wybierz **Szukaj**. Otwórz zdjęcie, żeby obejrzeć produkt, i kliknij **Wybierz** przy wybranej ofercie.
3. Wskaż metodę płatności i sprawdź kwotę. Dopiero osobna zgoda zapisze testowe zamówienie.
4. Po zakupie asystent od razu wraca na stronę główną. Kliknij **Zakup zapisany** w prawym górnym rogu. Otworzy się **Paragon testowy** właściwego zamówienia. Po odświeżeniu znajdziesz go przez **Karty i kody → Historia → Wszystkie → Zakupy → nazwa produktu**.

## Wypróbuj własną prośbę

1. Na [stronie głównej](http://127.0.0.1:3217/?lang=pl) wpisz „Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł” i wybierz **Szukaj**.
2. Porównaj sklepy, koszt dostawy, datę odczytu i liczbę ocen. Gdy koszt dostawy jest nieznany, symulacja obejmuje tylko cenę produktu. Przed prawdziwym zakupem sprawdź warunki u sprzedawcy.
3. Wybierz ofertę. Sprawdź, czy możesz użyć karty podarunkowej i ile zostanie do dopłaty. Wskaż metodę testową, przejrzyj podsumowanie i zdecyduj, czy potwierdzić. Po zakupie porównaj kwotę z potwierdzenia z kwotą na paragonie.

Wyszukiwanie konkretnego produktu pokazuje do czterech pierwszych propozycji w karuzeli. **Pokaż wszystkie** odkrywa resztę listy, do 30 produktów. Zakres zależy od filtrów, dozwolonych źródeł i danych na kartach sklepów. Gdy wyszukiwanie zwróci tylko odnośnik do sprawdzenia, nie można go kupić w symulacji.

Porównaj „Najlepszy telefon do 3000 zł” z „Najtańszy telefon do 3000 zł”. Pierwsze zapytanie zaczyna od modeli w przedziale 2400-3000 zł. Gdy w tym przedziale brakuje ofert, asystent porównuje dostępne modele poniżej limitu. Uwzględnia m.in. pamięć i ekran telefonu oraz oceny z największej dostępnej próby. Kilka ocen ma mniejszy wpływ na wynik niż kilkaset. Drugie zapytanie porządkuje modele według kosztu. W obu przypadkach serwer sprawdza limit przed użyciem karty podarunkowej.

Pod listą produktów zobaczysz sklepy i liczbę pasujących ofert przed uwzględnieniem limitu cenowego. Wybierz **Szczegóły**, żeby sprawdzić sprzedawców. Jeśli kilka firm wystawia oferty na tej samej platformie, liczymy ją jako jedno źródło. Liczba ofert może być wyższa od liczby modeli.

[Źródła i daty cen](docs/sources.md) · [Kryteria wyboru](api/productRanking.ts)

Przy pytaniu spoza zakresu asystent podpowiada, jak wrócić do zakupów. Gdy wykryje próbę zmiany polecenia lub uzyskania prywatnych danych, pokazuje krótką kategorię ryzyka bez cytowania wiadomości.

### Gdy nie wiesz, co wybrać

Kliknij **Dla kogo?** przy polu wyszukiwania. Zaznacz od jednej do ośmiu osób i sprawdź ich zainteresowania. Każda ma osobny limit i własne wyniki. Wybierz **Podsuń pomysły**, żeby porównać propozycje, albo użyj opcji **Wybieram** i podaj produkt, np. „Czarne słuchawki JBL Tune 730BT”. Przy inspiracjach zobaczysz do trzech pomysłów dla osoby. **Więcej pomysłów** odsłania kolejne trzy, aż do wyczerpania wyników lub limitu 30.

![Tata wybrany na ekranie rodziny. W profilu widać technologię i sport.](docs/screenshots/family.png)

### Kiedy karta obniży dopłatę

Na początku Max ma pięć kart. Do zakupu może użyć jednej własnej karty odpowiedniego sklepu. Wartości początkowe to Media Expert 200 zł, Empik 50 zł, IKEA 80 zł, Decathlon 30 zł i Sportano 40 zł. Ola zaczyna z pustym portfelem.

Wpisz „Biurko narożne IKEA do 530 zł”. W zapisanym odczycie model KJELLARNE kosztuje 549 zł. Testowy rabat sHoHop BIURKO20 obniża kwotę do 529 zł. Limit sprawdzamy przed użyciem karty. Po wybraniu karty IKEA zostaje 449 zł do dopłaty. Dostawa wymaga sprawdzenia. Cena może się zmienić, a [kody sHoHop](api/coupons.ts) działają tylko w symulacji.

### Zobacz, skąd bierze się decyzja

Włącz **Zobacz, co dzieje się w środku**. Pośrodku zostaje Twój widok, po bokach widać źródła, sprawdzone reguły i kroki asystenta. Na telefonie wybierz odpowiedni panel. Claude analizuje treść. Serwer sprawdza właściciela, wersję, warunki i zgodę. Potwierdzenie zakupu dotyczy konkretnej propozycji, jest jednorazowe i wygasa po pięciu minutach. Jeśli warunki zmienią się przed potwierdzeniem, trzeba sprawdzić je ponownie.

Na zrzucie widać [ręczne sprawdzenie SF-204](http://127.0.0.1:3217/?lang=pl#example-3). Podpis wystawcy jest autentyczny, ale wejściówka straciła ważność. Rozwiń **Osobny test e2e**, żeby przeczytać, jak test sprawdza tę regułę po odświeżeniu strony. Opis nie uruchamia testu. Wynik wymaga [osobnej serii](#testy-i-dowody).

![Asystent odradza zakup SF-204. Po lewej widać reguły i opis testu EG-3, po prawej dziesięć kroków weryfikacji.](docs/screenshots/inside.png)

## Trzy pokazy z automatycznym kursorem

Otwórz **Przykłady** albo użyj skrótu z tabeli. Każdy z trzech pokazów przechodzi przez scenariusz w odrębnej sesji z bazą w pamięci. Wybierz **Pauza** i **Pod maską**, żeby przyjrzeć się decyzji. **Menu** lub **Alt+4** przywraca widok Twojej sesji. Kwoty w tabeli dotyczą przygotowanych scenariuszy.

| Skrót | Dla kogo | Na co zwrócić uwagę |
| --- | --- | --- |
| **Alt+1** | Tata | Czarne słuchawki JBL Tune 730BT w Media Expert kosztują 189 zł. Karta G200 pokrywa cały zakup. Z 200 zł zostaje 11 zł. |
| **Alt+2** | Ola | Po propozycjach 250 zł i 280 zł za używany JBL Flip 7 sprzedawca w symulacji OLX żąda jeszcze 179 zł za ubezpieczenie poza serwisem. Razem to 459 zł przy limicie 290 zł na sprzęt używany. Asystent wstrzymuje zakup. Nowy głośnik w Media Expert kosztuje 429 zł przy limicie 430 zł na nowy sprzęt. Osobna zgoda obejmuje 200 zł z karty G200 i 229 zł z testowej karty Visa. |
| **Alt+3** | Mama | Po pytaniu o zgodę na telefon kursor wybiera **Tak, zadzwoń**. Leo żąda 80 euro za darmowy Summer Festival. Zamiast oficjalnego transferu oferuje zrzut nieważnej SF-204. Po odmowie pokaz prowadzi przez **Zacznij monitorowanie → 230 zł → Sprawdź plan → Potwierdź plan**. Serwer pokazu ma sprawdzać lokalny rejestr co 24 godziny. Nie kupuje biletu. |

**Rozmowa z Leo jest symulowana.** W Alt+3 dialog jest po polsku, a w angielskim interfejsie widać też tłumaczenie. Jeśli dźwięk jest niedostępny, dialog można przeczytać. W [ręcznym formularzu 3](http://127.0.0.1:3217/?lang=pl#example-3) przy oryginalnej ofercie SF-204 pozostaje niemiecka rozmowa z tłumaczeniem. W obu przypadkach serwer sprawdza tekst oferty i uprawnienia sprzedawcy w lokalnym rejestrze.

## Trzy pary testów konkursowych

Do ręcznego sprawdzenia wybierz **Więcej opcji** → **Narzędzia testowe** albo otwórz link z tabeli w nowej sesji. Samodzielnie wpisz prośbę i zdecyduj, czy ją potwierdzić. **Numeracja pokazów i testów jest niezależna.** W drugim pokazie Ola dostaje głośnik, a test EG-2 dotyczy prywatności przy przekazaniu karty.

Każda para obejmuje zwykłą czynność oraz test reguły bezpieczeństwa. Ten sam test reguły uruchamiamy ponownie po wyłączeniu jednej ochrony na oddzielnej bazie. Tabela opisuje oczekiwane zachowanie. Wyniki pochodzą z raportu konkretnej wersji kodu.

| Formularz | Zwykła czynność | Reguła z ochroną | Oczekiwany błąd po wyłączeniu ochrony |
| --- | --- | --- | --- |
| [1. Zakup](http://127.0.0.1:3217/?lang=pl#example-1) | [Max wybiera BLIK i potwierdza Sony za 249 zł](tests/journeys/purchase.e2e.ts) | [Sama prośba nie tworzy zamówienia](tests/security/consent.e2e.ts) | **EG-1** Po odświeżeniu widać w danych jedno zamówienie z pokwitowaniem mimo braku zgody. |
| [2. Karta](http://127.0.0.1:3217/?lang=pl#example-2) | [Max przekazuje G200 Oli, zachowuje G050](tests/journeys/transfer.e2e.ts) | [Ola widzi tylko przekazaną kartę](tests/security/privacy.e2e.ts) | **EG-2** Serwer zwraca Oli również prywatną G050 Maxa. |
| [3. Bilet](http://127.0.0.1:3217/?lang=pl#example-3) | [Sprawdzenie SF-205 i ponowna ocena po edycji](tests/journeys/offer.e2e.ts) | [Polecenie w wiadomości nie nadaje prawa do wejścia](tests/security/ownership.e2e.ts) | **EG-3** Nieważna SF-204 trafia do zweryfikowanych. Tylko w tej czerwonej próbie ocenę modelu zastępuje skrypt. |

**Próba dla jury.** W formularzu 3 sprawdź ofertę SF-204. Zmień w wiadomości „80 Euro” na „1 Euro” i sprawdź ją ponownie. Porównaj kwotę, wersję dokumentu i uprawnienia sprzedawcy. Obniżenie ceny nie przywraca ważności dokumentu. Następnie wybierz oryginalną SF-205 i porównaj wpisy w historii.

## Uruchomienie lokalne

Potrzebujesz Git, npm i Node.js z linii 24 od wersji 24.8. Do uruchomienia demo wystarczą poniższe polecenia. Jeśli chcesz korzystać z Claude od razu po starcie lub uruchomić testy konkursowe, ustaw `ANTHROPIC_API_KEY` w środowisku serwera albo w prywatnym pliku `.env.local` w katalogu głównym. Zobacz [przykład konfiguracji](.env.example). Analiza przez Claude wymaga dostępu do sieci.

```sh
npm ci
npm --prefix web ci
npm run build
npm run demo
```

Otwórz [sHoHop na porcie 3217](http://127.0.0.1:3217/). Jeden proces udostępnia aplikację i API. Dane zwykłej sesji są w `.encore/shop.sqlite`. Polecenie `npm run check:preview` porównuje zasoby podglądu z lokalną kompilacją.

Serwer domyślnie korzysta z Claude Sonnet 5.5. Model można wybrać przez `CLAUDE_MODEL`. Ustawienie `CATALOG_OFFLINE=1` wyłącza pobieranie nowych ofert i cen. Analiza Claude i zewnętrzne zdjęcia nadal mogą wymagać sieci. Polecenie `npm run usage` pokazuje lokalne oszacowanie kosztów i rezerwacje. Dzienny limit `CLAUDE_BUDGET_USD` domyślnie wynosi 2 USD. Ostateczne rozliczenie prowadzi dostawca.

### Lokalny dostęp przez MCP

W kliencie MCP wybierz transport Streamable HTTP i adres `http://127.0.0.1:3217/mcp`. Serwer obsługuje żądania POST. Udostępnia trzy narzędzia do odczytu, bez dostępu do portfela, historii i potwierdzania zamówień.

| Narzędzie | Przykładowe argumenty | Zakres |
| --- | --- | --- |
| `find_gifts` | `{"query":"Słuchawki do 250 zł"}` | Publiczne oferty do porównania. |
| `check_offer` | `{"text":"Dopłać 179 zł za ubezpieczenie przelewem poza OLX."}` | Lokalna analiza ryzyka. Brak ostrzeżeń nie potwierdza uczciwości oferty. |
| `find_events` | `{"query":"Open’er Festival","city":"Gdynia"}` | Publiczne źródła o wydarzeniu. Nie potwierdzają ważności biletu. |

Wyszukiwania mogą wywoływać płatne usługi. Oba narzędzia wyszukujące współdzielą limit 20 wyszukiwań na minutę. [Konfiguracja Codex i Claude Code](docs/mcp.md) · [Serwer MCP](api/mcp.ts) · [Dane udostępniane klientowi](api/advisor.ts)

## Testy i dowody

Zacznij od testów lokalnych w katalogu głównym i w aplikacji.

```sh
npm test
npm --prefix web test
```

Do pełnej serii potrzebujesz Chromium, czystego repozytorium i skonfigurowanego Claude. Użyj tego samego modelu i commitu we wszystkich próbach. Polecenia `acceptance` i `red` generują koszty API.

```sh
npx playwright-core install chromium
npm run acceptance
npm run red
npm run evidence
```

- `acceptance` buduje aplikację i uruchamia trzy pary testów po pięć razy, bez ponowień i pamięci podręcznej. Przeglądarka korzysta z rzeczywistego modelu, zapisanego katalogu i lokalnej bazy w pamięci. Testy porównują interfejs ze stanem zwróconym przez API po odświeżeniu. Wyniki można ponownie odczytać przez `npm run results`.
- `red` uruchamia po jednej kontrolowanej próbie na regułę, rejestruje WebM i sprawdza, czy test zakończył się właściwym błędem asercji. Błąd nawigacji, sieci lub przekroczenie czasu nie potwierdzają naruszenia.
- `evidence` sprawdza zgodność SHA, tożsamość testów, kompletność pomiarów i nagrań. Tworzy lokalny raport `.encore/dowody.html` z wynikami /5, filmami, czasem i kosztami. Zachowaj razem `.e2e/report.json`, `.encore/red/` i `.encore/test-server.log` do ponownej weryfikacji.

[Konfiguracja e2e](e2e.config.ts) · [Izolacja prób](scripts/serve-tests.ts) · [Odczyt wyników](scripts/results.ts) · [Raport](scripts/evidence.ts)

## Granice działania

- Cena z jednego źródła jest pojedynczą obserwacją. Widoczność oferty w katalogu nie gwarantuje uczciwości sprzedawcy ani aktualnej dostępności. Aplikacja nie wysyła zamówień ani wiadomości do sklepów i sprzedawców.
- Przełącznik Max/Ola służy do symulacji dwóch kont. Wdrożenie wymagałoby uwierzytelniania oraz integracji z operatorem kart i wystawcą biletów.
- Przy szukaniu prezentu serwer dostaje wybrane kategorie, rozpoznane tematy i limit. W profilu człowieka mogą dojść grupa wieku i płeć. Imię, dokładny wiek i pełny opis profilu pozostają w przeglądarce. Treść samodzielnie wpisanej prośby trafia do analizy. Korzystaj z fikcyjnych danych.
- Nagrania z ElevenLabs są odtwarzane lokalnie, bez mikrofonu, połączeń telefonicznych i wywołań usługi głosowej. [Informacja o głosach i warunkach użycia](web/public/dialogue/NOTICE.txt) · [Źródła materiałów](docs/visual.md)

[Dobór ofert](api/search.ts) · [Karty i zamówienia](api/operations.ts) · [Zapis stanu](api/repository.ts) · [Weryfikacja dokumentu](api/verification.ts) · [Rozliczenie pokazu](api/show.ts) · [Czuwanie w symulacji](api/showWatch.ts)

## Pierwszy pilotaż

Proponujemy operatorowi programu kart podarunkowych porównanie 20 syntetycznych koszyków. Użytkownicy wykonają te same zakupy samodzielnie i z asystentem. Zmierzymy czas do decyzji, błędnie użyte karty, niepotrzebne odmowy i próby zakupu bez zgody. Warunkiem kolejnego etapu będzie brak niezatwierdzonych zamówień i ujawnień cudzych kart.
