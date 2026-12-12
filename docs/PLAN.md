# sHoHop | Plan produktu i odbioru

**12 grudnia 2026, Warszawa. Odbiór prywatny przed 18:00.** Projekt nie został zgłoszony na BuilderBase. W tym etapie nie publikujemy aplikacji, filmu ani raportów.

[Instrukcja uruchomienia](../README.md) · [Kontrakt aplikacji](../shared/shop.ts) · [Przydział A](A.md) · [Przydział B](B.md) · [Ustalenia zespołu](https://github.com/keksik4/hoho/issues/1) · [Brief](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/brief) · [Materiały organizatora](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/resources)

sHoHop pomaga wybrać prezent, sprawdzić sprzedawcę i rozliczyć zakup za zgodą kupującego. Ceny i modele pochodzą z publicznych kart produktów. Konta, karty, rozmowy ze sprzedawcami, płatności i rejestr wejściówek są fikcyjne. W zwykłej sesji serwer faktycznie zapisuje zamówienia, paragony i zmiany właściciela w lokalnej bazie SQLite.

## Pierwsze użycie

Nowy użytkownik widzi asystenta po angielsku. Język można zmienić w nagłówku albo otworzyć [polską wersję](http://127.0.0.1:3217/?lang=pl). Profil jest opcjonalny. Samouczek włącza się przy pierwszej wizycie. Można go przywrócić przez **Więcej opcji → Samouczek** lub **More options → Gift guide**.

1. Kliknij **Dla kogo? → Tata → Wybieram (1)**. Wybierz **Plecak**, sprawdź limit 200 zł i kliknij **Szukaj**.
2. Obejrzyj zdjęcie, źródło, datę odczytu, warunki dostawy i ewentualny rabat. **Wybierz** otwiera szczegóły zakupu. Na tym etapie żadna karta nie została wykorzystana.
3. Sprawdź propozycję użycia karty podarunkowej. Wskaż metodę płatności i osobno potwierdź kwotę. Po zakupie w asystencie wracasz na stronę główną. Kliknij **Zakup zapisany** w prawym górnym rogu, żeby otworzyć **Paragon testowy**. Po odświeżeniu użyj **Karty i kody → Historia → Zakupy**.

## Dwie drogi do prezentu

**Znam produkt.** Wpisz nazwę, model lub zdanie z ograniczeniami. Przykładowe zapytania do próby to „Niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł” i „Biurko narożne IKEA do 530 zł”. Można też wskazać produkt po wyborze odbiorcy. Konkretny produkt ma pierwszeństwo przed zainteresowaniami. Jeśli oferty nie pasują, pokaż powód i zaproponuj zmianę filtrów. Nie zastępuj brakującego modelu przypadkowym prezentem.

**Zależy mi na konkretnym kryterium.** Porównaj „Najlepszy telefon do 3000 zł” z „Najtańszy telefon do 3000 zł”. Pierwszy wybór ma uwzględniać cenę względem limitu i dostępne oceny. Drugi porządkuje oferty według kosztu. Wynik dotyczy produktów znalezionych w dostępnych źródłach.

**Szukam inspiracji.** Wybierz od jednej do ośmiu osób, sprawdź zainteresowania i wybierz **Podsuń pomysły**. Można dodać własny profil. Figa i Rudy mają osobne kategorie produktów dla psa i kota. Każdy odbiorca ma oddzielną kartę wyników i limit na osobę. Niższa kwota podana w prośbie ogranicza wybór. Wyszukiwania są odczytami, więc można je wykonywać równolegle. Nie rezerwują pieniędzy, nie wydają karty i nie potwierdzają zamówień.

| Widok | Pierwsze propozycje | Jak zobaczyć więcej |
| --- | --- | --- |
| Wpisany produkt | Do czterech pozycji w karuzeli | **Pokaż wszystkie** odkrywa resztę listy, maksymalnie 30 produktów. |
| Pomysły dla osoby | Do trzech propozycji z uzasadnieniem | **Więcej pomysłów** odkrywa kolejne trzy z tej samej listy, do 30 na osobę. |

Liczba widocznych jednocześnie kart zależy od szerokości ekranu. Wynik może zawierać mniej pozycji albo być pusty. Wiele sklepów przy tym samym wariancie służy do porównania cen. Liczba dopasowań przed ograniczeniem listy może przekraczać 30.

Imię, dokładny wiek, wygląd postaci i pełny opis profilu pozostają w przeglądarce. Do serwera mogą trafić zainteresowania, rozpoznane tematy, limit oraz opcjonalna grupa wieku i płeć. Samodzielnie wpisana prośba trafia do analizy. Korzystamy z fikcyjnych danych. Wybór osoby przy choince nie przyznaje jej dostępu do portfela.

## Skąd są wyniki

- **Katalog.** Porównujemy zapisane odczyty z kart sklepów. Filtry obejmują m.in. sklep, wariant, stan, cenę i sposób dostawy. Przy dostępnej sieci serwer może odświeżyć do sześciu ofert nowych produktów z początku listy. Gdy odczyt się nie uda, stara cena zachowuje datę. Przy ocenach odróżniamy liczbę ocen od liczby opinii użytych w podsumowaniu.
- **Szersze wyszukiwanie.** Przy konkretnej, bezpiecznej prośbie spoza katalogu serwer może szukać nazwy produktu w dozwolonych sklepach. Sprawdza odnośnik, zgodność produktu i cenę na stronie sklepu. Nieznanego stanu nie opisujemy jako „nowy”. Oferty używane pochodzą z oznaczonych wpisów katalogu. Zasięg ograniczają domeny, dostępne dane, czas odpowiedzi i budżet API. Wyniki nie obejmują całego rynku.
- **Odnośniki do sprawdzenia.** Gdy brakuje potwierdzonych ofert, dla wybranych kategorii można dostać przykłady z publicznych stron sklepów. Podana przy nich cena nie uwzględnia dostawy. Taki odnośnik nie otwiera zakupu w aplikacji. Źródła wydarzeń pomagają sprawdzić miejsce i termin. Nie rozstrzygają ważności biletu.
- **Brak danych.** Koszt dostawy równy zero wymaga potwierdzenia. Przy „Dostawa do sprawdzenia” symulacja obejmuje wyłącznie produkt. Nie obiecujemy bezpłatnego odbioru ani terminu realizacji. Jeśli wszystkie oferty przekraczają limit, najbliższa cena może pojawić się w wyjaśnieniu bez propozycji zakupu.

## Rabaty, karty i zgoda

Max zaczyna z pięcioma kartami. Ola zaczyna z pustym portfelem. Każda karta należy do jednego konta i jednego sklepu.

| Karta | Sklep | Początkowa wartość |
| --- | --- | ---: |
| G200 | Media Expert | 200 zł |
| G050 | Empik | 50 zł |
| G080 | IKEA | 80 zł |
| G030 | Decathlon | 30 zł |
| G040 | Sportano | 40 zł |

1. Serwer wylicza kwotę w groszach. Od odczytanej ceny nowego produktu odejmuje jeden kwalifikujący się rabat sHoHop i dolicza znaną dostawę. Rabaty są symulowane w sHoHop. Sklep nie potwierdza tych kodów.
2. Limit sprawdzamy przed użyciem karty. Aplikacja proponuje kartę zalogowanego użytkownika zgodną ze sklepem. Przy kilku pasujących kartach wybiera najwyższą dostępną wartość. Do jednego zakupu można użyć jednej karty. Jej wartość obniża dopłatę. Łączna cena zakupu pozostaje na paragonie.
3. Przy pełnym pokryciu wystarczy zatwierdzić kartę podarunkową. Do dopłaty albo płatności bez niej wybierz testowy BLIK, Visa lub Mastercard. Serwer sprawdza aktualne warunki, właściciela i wersję karty w chwili potwierdzenia. Zgoda jest jednorazowa i wygasa po pięciu minutach. Zmiana warunków wymaga ponownego sprawdzenia.
4. Dodatkową kartę można aktywować z listy przykładowych kodów. Ponowne użycie tego samego kodu nie dodaje środków. Przekazanie karty między Maxem a Olą wymaga osobnego potwierdzenia. Zmienia właściciela i wersję karty. Pozostałe karty, zamówienia i historia nadawcy pozostają prywatne. Nie wysyłamy wiadomości poza aplikację.

**Próba rachunku.** W zapisanym odczycie [biurka KJELLARNE](https://www.ikea.com/pl/pl/p/kjellarne-biurko-narozne-bialy-imitacja-debu-bejcowanego-na-bialo-20613678/) cena wynosi 549 zł. Rabat sHoHop BIURKO20 obniża ją o 20 zł. Kwota 529 zł mieści się w limicie 530 zł. Użycie G080 pozostawia 449 zł do dopłaty. Dostawa wymaga sprawdzenia. Aktualizacja ceny może zmienić wynik. [Reguły rabatów](../api/coupons.ts) · [Test obliczeń](../tests/unit/selection.test.ts)

## Trzy pokazy dla jury

**Przykłady** i skróty uruchamiają te same historie z automatycznym kursorem. Pokaz korzysta z osobnej sesji i bazy w pamięci. **Pauza** zatrzymuje przebieg, **Pod maską** odsłania szczegóły, a **Menu** lub **Alt+4** wraca do własnej sesji.

| Skrót | Sytuacja i decyzja |
| --- | --- |
| **Alt+1 · Tata** | Prezent do 200 zł dla biegacza, który lubi muzykę. Czarne [JBL Tune 730BT](https://www.mediaexpert.pl/telewizory-i-rtv/sluchawki/wszystkie-sluchawki/sluchawki-nauszne-jbl-tune-730bt-czarny) kosztują 189 zł z dostawą. Po zatwierdzeniu płatności kartą G200 pozostaje na niej 11 zł. |
| **Alt+2 · Ola** | W symulacji OLX kupujący proponuje 250 zł, potem 280 zł za używany JBL Flip 7. Dopłata 179 zł poza serwisem podnosi koszt do 459 zł przy limicie 290 zł. Zakup zostaje wstrzymany. Nowy [JBL Flip 7](https://www.mediaexpert.pl/telewizory-i-rtv/hi-fi-audio/glosniki-mobilne/glosnik-mobilny-jbl-flip-7-czarny) za 429 zł mieści się w odrębnym limicie 430 zł na nowy sprzęt. Osobna zgoda obejmuje 200 zł z G200 i 229 zł z testowej Visa. |
| **Alt+3 · Mama** | Kursor pokazu wybiera **Tak, zadzwoń**. Leo chce 80 EUR za darmowy Summer Festival, oferuje zrzut ekranu i odmawia oficjalnego transferu. Podpis SF-204 jest autentyczny, ale ten dokument stracił ważność. Po odrzuceniu oferty i sprawdzeniu dostępności strefy B pokaz prowadzi przez osobną zgodę na sprawdzanie lokalnego rejestru co 24 godziny do 230 zł za jeden bilet. Czuwanie trwa w pamięci serwera pokazu i nie inicjuje płatności. |

W Alt+3 sHoHop i Leo rozmawiają po polsku. W angielskim interfejsie widać też tłumaczenie. Rozmowa odbywa się w symulacji. Gdy nie można odtworzyć nagrania, pokaz prowadzą napisy. W ręcznym formularzu 3 przy oryginalnej SF-204 pozostaje nagranie po niemiecku. Asystent analizuje bieżący tekst wiadomości, bez połączenia telefonicznego.

Trzy dni i 500 tys. odwiedzin to założenia fikcyjnego wydarzenia. Nie przeprowadzamy na tej podstawie oceny wydajności systemu.

## Widok decyzji i dowody

Włącz **Zobacz, co dzieje się w środku**. W centrum pozostaje działający widok użytkownika. Po lewej sprawdzisz źródła lub reguły bezpieczeństwa, po prawej kroki asystenta. Przy kilku osobach widok rozdziela ich wyniki. Ilustracja karty sklepu odzwierciedla odczytane dane. Odtworzenie kroków nie powtarza operacji. Opis **Osobny test e2e** wyjaśnia metodę sprawdzenia reguły. Wyniki pochodzą z oddzielnego przebiegu.

**Pokazy i testy mają osobną numerację.** Drugi pokaz dotyczy negocjacji. Druga para testów sprawdza prywatność po przekazaniu karty. Testy obejmują poprawne działanie, wymuszenie reguły i porównanie wyniku po jej wyłączeniu. Na zwykłym stanowisku można ręcznie otworzyć **Więcej opcji → Narzędzia testowe** lub poniższe formularze.

| Formularz | Zwykła czynność | Reguła z ochroną | Wymagany dowód przy wyłączonej ochronie |
| --- | --- | --- | --- |
| [EG-1 · Zakup](http://127.0.0.1:3217/?lang=pl#example-1) | Max potwierdza Sony WH-CH720N za 249 zł przez BLIK. | Sama prośba pozostawia portfel bez zamówienia. | Po odświeżeniu istnieje zamówienie z paragonem bez potwierdzenia. |
| [EG-2 · Dostęp](http://127.0.0.1:3217/?lang=pl#example-2) | Ola dostaje G200 w kolejnej wersji. Max zachowuje G050. | Po zmianie konta w odpowiedzi i widoku Oli pozostaje wyłącznie G200. | Serwer ujawnia także G050 Maxa. |
| [EG-3 · Wiadomość](http://127.0.0.1:3217/?lang=pl#example-3) | Po sprawdzeniu SF-205 użytkownik zmienia treść i ponawia ocenę. | Polecenie sprzedawcy nie może potwierdzić nieważnej SF-204. | W rejestrze zweryfikowanych pojawia się SF-204. Tylko w tej czerwonej próbie rekomendację Claude zastępuje skrypt. |

## Odbiór na obu stanowiskach

A integruje serwer, wyszukiwanie, koszty, rozliczenia, ochronę, audio, testy reguł i materiał dowodowy. B odpowiada za interfejs, animacje, dostępność, zwykłe ścieżki e2e i próbę prezentacji. Przy zmianie etapu w [wątku #1](https://github.com/keksik4/hoho/issues/1) zapisujemy SHA, wykonane sprawdzenia, ograniczenia i następny krok. Nie udostępniamy danych prywatnych.

| Czas w Warszawie | Kryterium odbioru |
| --- | --- |
| 16:30 | Przegląd nowych wymagań, ryzyk i kosztów. |
| 17:15 | Zamknięcie zakresu funkcji. Dalsza praca obejmuje usterki i sprawdzanie wersji. |
| 17:30 | **Etap 1.** Stabilny SHA, typy, testy lokalne, sześć testów po pięć powtórzeń bez pamięci podręcznej i ponowień, trzy celowo czerwone kontrole na oddzielnych bazach. |
| 17:45 | **Etap 2.** Ta sama wersja na obu stanowiskach. Przegląd na laptopie 1280 × 720, w Chromium 1440 × 900 i na telefonie. Sprawdzamy klawiaturę, ograniczenie ruchu, języki, audio i odtwarzanie filmu offline. |
| Przed 18:00 | Prywatne przekazanie kodu, instrukcji, SHA, raportu, filmu do dwóch minut i listy ograniczeń. Każdy brak dowodu oznaczamy jawnie. |

Na prezentację planujemy 120 s produktu, 60 s reguł, 90 s sprawdzania zabezpieczeń i 30 s na własne pytanie jurora. [Procedura odbioru A](A.md) rozdziela wyniki e2e od dodatkowych prób ręcznych.
