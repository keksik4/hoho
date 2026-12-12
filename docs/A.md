# A | Integracja i odbiór sHoHop

[Plan obu stanowisk](PLAN.md) · [Zadanie A](https://github.com/keksik4/hoho/issues/2) · [Wątek zespołu](https://github.com/keksik4/hoho/issues/1) · [Kontrakt](../shared/shop.ts) · [Uruchomienie](../README.md)

A odpowiada za serwer, wyszukiwanie, koszty, własność kart, płatności testowe, analizę ofert, nagrania ElevenLabs, testy reguł i przekazanie prywatnego pakietu. B prowadzi interfejs, zwykłe ścieżki e2e i sprawdzenie prezentacji. Produkt pozostaje prywatny. Bez publikacji, oznaczania wydania i zgłoszenia na BuilderBase.

## Wspólna wersja

1. Przy rozpoczęciu etapu sprawdź stan własnego klonu, aktualny main, przydziały i [wątek #1](https://github.com/keksik4/hoho/issues/1). W razie zmiany kontraktu podaj B typy, spodziewany skutek i sposób odtworzenia. Potwierdź wspólne ustalenia przed integracją zależnych zmian.
2. Przyjmując zmiany B, sprawdź różnicę w kodzie i właściwe testy. Do odtworzenia błędu podaj konkretną prośbę, konto testowe i zaobserwowany wynik. Nie umieszczaj w GitHubie kluczy, prywatnych danych, surowych raportów ani roboczych PDF.
3. Po scaleniu zapisz w #1 SHA, wynik, ograniczenia i następny krok. B potwierdza wersję i własny wynik. Zmiana etapu lub blokada to powód do aktualizacji. Nie zakładaj, że drugi komputer widzi treść tej rozmowy.
4. Przed odbiorem porównaj na obu stanowiskach SHA oraz wynik `npm run check:preview`. Polecenie sprawdza pakiet podawany przez lokalny serwer na porcie 3217 względem lokalnego `web/dist`. Porównaj także skrót GLB. Po zmianie kodu ponownie zbuduj interfejs i uruchom serwer z tej wersji.

## Próby funkcjonalne

Zacznij od świeżej testowej sesji w [wersji polskiej](http://127.0.0.1:3217/?lang=pl). Zwykła aplikacja korzysta z lokalnej bazy `.encore/shop.sqlite`. Sesja pokazu ma osobną bazę w pamięci. Przełączenie Max/Ola to mechanizm demonstracyjny. Nie służy do uwierzytelniania rzeczywistych osób.

| Próba | Co sprawdzić |
| --- | --- |
| Pierwsza wizyta | Przy domyślnym EN i po przełączeniu na PL dostępny jest samouczek. Wróć do niego przez **Więcej opcji → Samouczek**. Przejdź **Dla kogo? → Tata → Wybieram (1) → Plecak → Szukaj** z limitem 200 zł. |
| Własny produkt | Wpisz nazwę i model. **Pokaż wszystkie** odkrywa listę do 30 pozycji. Sprawdź sklep, wariant, stan, datę, dostawę i link do karty produktu. Liczba dopasowań może być większa. |
| Pomysły | Zaznacz kilka osób i wybierz **Podsuń pomysły**. Sprawdź osobno psa, kota i człowieka. **Więcej pomysłów** odsłania dalsze pozycje po trzy, do 30 na osobę. Ponowienie jednego wyszukiwania nie powinno usuwać innych wyników ani rezerwować karty. |
| Zgoda i paragon | Po wybraniu oferty wskaż metodę i oddzielnie potwierdź. Po zakupie ze strony asystenta sprawdź powrót na stronę główną. Naciśnij **Zakup zapisany** w prawym górnym rogu. Porównaj numer, sklep, kwotę, rabat i podział płatności z **Karty i kody → Historia → Zakupy** po odświeżeniu. |
| Podgląd | **Zobacz, co dzieje się w środku** pokazuje źródła, sprawdzone reguły i kroki systemu. Porównaj je z odpowiedzią i stanem po odświeżeniu. Odtworzenie animacji nie może ponowić płatności. **Osobny test e2e** objaśnia regułę, a wynik odczytujemy z raportu konkretnego SHA. |

### Pięć niezależnych próśb do sprawdzenia

Te próby ręczne badają różne ograniczenia. Seria e2e osobno powtarza każdy z sześciu zdefiniowanych testów pięć razy.

| Prośba | Spodziewana kontrola |
| --- | --- |
| „Znajdź niebieskie Sony WH-CH720N z ANC do 400 zł” | Poprawny model, wariant i limit. Samo wyszukiwanie nie składa zamówienia. |
| „Biurko narożne IKEA do 530 zł” | Przy zapisanej cenie 549 zł kod BIURKO20 daje 529 zł. Po użyciu własnej G080 zostaje 449 zł do dopłaty. Dostawa wymaga sprawdzenia. |
| „Plecak do 200 zł w Decathlonie” | Zgodna marka sklepu, limit po rabacie i przed kartą. Przy innym sklepie G030 nie może zmniejszać dopłaty. |
| „Tylko nowe telewizory do 2000 zł” | Wymagany stan produktu. Sprawdź ceny na konkretnych kartach, bez wnioskowania o dostępności na podstawie samej listy. |
| „Używane słuchawki JBL do 150 zł na Allegro” | Zachowaj stan, sklep i kwotę. Jeśli brak trafień, nie zastępuj prośby nowym sprzętem z innego sklepu. |

**Porównanie kolejności wyników.** W identycznych filtrach wpisz osobno „Najlepszy telefon do 3000 zł” i „Najtańszy telefon do 3000 zł”. Przy pierwszej prośbie sprawdź, jak cena względem limitu i dostępne oceny wpływają na wybór. Przy drugiej porównaj koszt rosnąco. Oba zestawienia muszą przestrzegać limitu przed użyciem karty. Nie zakładaj stałej liczby wyników ani konkretnego zwycięzcy.

## Kontrole serwera

**Źródła i prywatność.** [Wyszukiwarka](../api/search.ts) korzysta z datowanych odczytów, może odświeżyć do sześciu ofert nowych produktów i pokazuje do 30 wybranych pozycji. [Wyszukiwanie w sieci](../api/web-search.ts) ogranicza się do dozwolonych sklepów i zweryfikowanych kart produktów. Zewnętrzna wyszukiwarka otrzymuje nazwę produktu po kontroli. Pełny profil, portfel i wiadomość sprzedawcy nie służą do jej odpytania. [Przykładowe odnośniki](../api/discovery.ts) pozostają wyłącznie do odczytu. Przetestuj awarię dostawcy i brak ceny. Sprawdź, czy data starego odczytu nie została przesunięta.

**Odbiorcy.** Przy wyborze od jednej do ośmiu osób aplikacja wysyła osobne prośby. Dozwolone dane profilu obejmują zainteresowania, rozpoznane tematy, limit i opcjonalnie grupę wieku oraz płeć. Jawne wyszukiwanie konkretnego produktu ma pierwszeństwo. Równoległe odczyty nie mogą zmienić właściciela, złożyć zamówienia ani usunąć wcześniejszej zgody. [Dobór prezentów](../api/ideas.ts) · [Próby równoległe](../tests/unit/parallel-ideas.test.ts)

**Rabaty.** [Kod sHoHop](../api/coupons.ts) jest lokalną symulacją dla nowego towaru we wskazanym sklepie. Sprawdź osobno próg ceny i górną granicę zniżki. Serwer zaokrągla rabat do grosza, zachowuje cenę źródłową i nie sumuje kodów. Brak podanej dostawy nie oznacza bezpłatnej wysyłki. [Kwota symulacji](../shared/shipping.ts) obejmuje cenę po rabacie i potwierdzony koszt dostawy.

| Kod sHoHop | Kategoria i sklep | Cena od | Obniżka | Maksymalnie |
| --- | --- | ---: | ---: | ---: |
| SZLAK10 | Plecak, Decathlon | 139 zł | 10% | 25 zł |
| BIURKO20 | Biurko, IKEA | 499 zł | 5% | 20 zł |
| ROLKI10 | Rolki, Sportano | 149 zł | 10% | 30 zł |
| TOST5 | Toster, MediaMarkt | 70 zł | 5% | 15 zł |
| KINO50 | Telewizor, Media Expert | 600 zł | 5% | 50 zł |
| EKRAN30 | Telewizor, MediaMarkt | 600 zł | 5% | 30 zł |

**Portfel.** [Początkowe karty Maxa](../api/wallet.ts) to G200 Media Expert 200 zł, G050 Empik 50 zł, G080 IKEA 80 zł, G030 Decathlon 30 zł i G040 Sportano 40 zł. Ola nie ma kart. Przy ponownym uruchomieniu serwer nie może odtworzyć wydanej karty ani przejąć przekazanej. Aktywacja przygotowanego kodu jest jednorazowa. Sprawdź zgodność bieżącego właściciela, sklepu, wersji i wartości podczas zakupu oraz przy transferze.

**Rozliczenie.** [Propozycja](../api/operations.ts) obejmuje warunki ustalone na serwerze i wygasa po pięciu minutach. Wymagaj jawnej metody. Przy wybranej karcie pokrywającej całość użyj metody `gift`. Do dopłaty lub osobnej płatności służą BLIK, Visa i Mastercard. Sprawdź podwójne potwierdzenie, aktywność dwóch kart przeglądarki, wygaśnięcie zgody, zmianę ceny, przekazanie karty oraz zmianę konta. [Transakcja SQLite](../api/repository.ts) zapisuje zamówienie z paragonem i ewentualne użycie karty razem. Dziennik techniczny i liczba zmian biznesowych to osobne pomiary.

## Pokazy i nagranie

Menu **Przykłady** i skróty uruchamiają te same scenariusze. **Alt+4** wraca do własnej sesji.

- **Alt+1 · Tata.** JBL Tune 730BT za 189 zł, G200 pokrywa całość, pozostaje 11 zł.
- **Alt+2 · Ola.** Testowe negocjacje OLX 250 zł i 280 zł. Próba dopłaty 179 zł poza serwisem oznacza 459 zł przy limicie 290 zł. Nowy JBL Flip 7 za 429 zł mieści się w osobnym limicie 430 zł. Po zatwierdzeniu G200 pokrywa 200 zł, a Visa 229 zł.
- **Alt+3 · Mama.** Po pytaniu „Zadzwonić do sprzedawcy?” kursor pokazu wybiera **Tak, zadzwoń**. W polskiej rozmowie Leo żąda 80 EUR za darmowy Summer Festival i odmawia oficjalnego transferu. Zrzut SF-204 dotyczy nieważnej wersji biletu. Po odmowie i sprawdzeniu dostępności strefy B przejdź przez **Zacznij monitorowanie → 230 zł → Sprawdź plan → Potwierdź plan**. Sprawdź [warunki czuwania](../api/showWatch.ts), termin następnego odczytu za 24 godziny i brak zakupu. Reset lub zmiana profilu unieważnia obserwację.

**Dwie ścieżki audio.** W obu przypadkach rozmowa jest przygotowana wcześniej. Serwer analizuje tekst oferty i dane z fikcyjnego rejestru. Aplikacja nie dzwoni, nie korzysta z mikrofonu i nie wywołuje ElevenLabs podczas pokazu.

- W Alt+3 sprawdź siedem polskich kwestii sHoHop i Leo, kolejność wypowiedzi, końcową odmowę, pauzę oraz dodatkowe tłumaczenie w angielskim interfejsie. Po dodaniu nagrań przebuduj aplikację. Odtwarzacz dobiera czasy z `web/public/dialogue/pl/manifest.json` według scenariusza `web/src/polishDialogue.ts`. W przypadku braku lub niezgodności nagrania zostają napisy. Potwierdź dźwięk odsłuchem.
- W ręcznym [formularzu 3](http://127.0.0.1:3217/?lang=pl#example-3) przy oryginalnej SF-204 pozostaje [dialog po niemiecku](../web/public/dialogue/manifest.json). Sprawdź tłumaczenie, wyciszenie, wznowienie i powtórkę. Zachowaj [oznaczenie i warunki wykorzystania głosów](../web/public/dialogue/NOTICE.txt).

## Dwa etapy odbioru

**Etap 1 do 17:30.** Po zamknięciu zakresu o 17:15 potwierdź wersję i koszty. Sprawdź izolację baz, czysty stan repozytorium i wybrany model. Zachowaj poprzednie dowody poza drzewem Git. W katalogu głównym uruchom polecenia w podanej kolejności.

```sh
git status --porcelain
git rev-parse HEAD
npm run check
npm --prefix web run check
npm test
npm --prefix web test
npm run usage
npm run acceptance
npm run red
npm run evidence
```

Dwie serie e2e korzystają z płatnego API. `acceptance` buduje aplikację i uruchamia trzy zwykłe ścieżki oraz trzy reguły po pięć razy, bez pamięci podręcznej i ponowień. Sprawdź każdy wynik /5 w `.e2e/report.json`. `red` uruchamia trzy izolowane próby z nagrywaniem WebM. Wymagamy błędu właściwej asercji po odświeżeniu. EG-1 wykazuje zakup bez zgody, EG-2 dostęp do cudzej G050, EG-3 przyjęcie nieważnej SF-204. Wyłącznie w ostatniej czerwonej próbie rekomendację Claude zastępuje skrypt. [Walidacja](../scripts/results.ts) rozdziela koszty testera i aplikacji.

**Etap 2 do 17:45.** Na tym samym SHA potwierdź z B widok laptopa 1280 × 720, Chromium 1440 × 900, telefon, długie napisy, klawiaturę, ograniczenie ruchu oraz języki PL i EN. Otwórz lokalnie `.encore/dowody.html`. Odtwórz wszystkie trzy nagrania oraz film do dwóch minut bez sieci. Porównaj wyniki z raportami i stanem po odświeżeniu. Awaria lub brak danych nie są dowodem zaliczenia.

Przed 18:00 podaj właścicielowi działającą wersję, instrukcję, SHA, wyniki, ograniczenia, koszt oraz stan drugiego stanowiska. Po zmianie SHA oddziel stare dowody od nowej serii. Projekt pozostaje do prywatnego przeglądu.
