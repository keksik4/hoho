# Encore Guard | Plan produktu i odbioru

**12 grudnia 2026, Warszawa. Wersja po decyzji o rodzinnym wyborze 3D.** [Ustalenia zespołu](https://github.com/keksik4/hoho/issues/1) · [Kontrakt](../shared/shop.ts) · [Brief](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/brief) · [Materiały organizatora](https://builderbase.com/track-dashboard/track-i-agentic-ai-e2e/resources)

Encore Guard pomaga znaleźć prezent i bezpiecznie go wręczyć. Możesz znać wymarzony model albo wiedzieć tylko, że ktoś lubi muzykę i masz 200 zł. Agent sprawdza ofertę, liczy koszt, dopasowuje karty i ostrzega przed podejrzaną wiadomością. O zakupie i przekazaniu decyduje człowiek. Zimą aplikacja ma świąteczną oprawę. Zasady sprawdzania prezentu działają także przy innych okazjach.

## Od pomysłu do wyboru

Na pierwszym ekranie jest czat. Można od razu wpisać własny produkt. Plus „Dla kogo?” w prawym dolnym rogu pola otwiera drugą ścieżkę, gdy brakuje pomysłu.

1. Przy choince w przestrzennej scenie z Blendera stoją Ola, mama, tata, babcia, dziadek, wujek, ciocia i pies. Nad wyborem pracujemy na tym Macu przez lokalny serwer MCP. Bez zdjęć rodziny. Postacie reagują na kursor, dotyk i klawiaturę. W razie braku WebGL pozostaje działający wybór z ilustracjami.
2. Można zaznaczyć kilka osób. Szara postać z plusem służy do dodania bliskiego i jego zainteresowań. Krótka animacja przenosi zaznaczone miniatury do czatu. Kiedy użytkownik ograniczył ruch, wybór działa bez animacji.
3. Etykieta „Limit na osobę” wskazuje, jak rozumiemy kwotę. Każda osoba otrzymuje własne propozycje, z uzasadnieniem powiązanym z zainteresowaniami. Wspólny prezent i równy podział jednej kwoty to inne zadania. Nie rozdzielamy wartości karty automatycznie.
4. Imiona dodanych bliskich i wygląd postaci zostają w przeglądarce. Serwer przyjmuje wyłącznie zestawy dozwolonych zainteresowań i kwotę. Podpowiedź nie nadaje uprawnień nowemu odbiorcy. Transfer jest możliwy tylko pomiędzy właściwymi kontami w lokalnym rejestrze.
5. Sezonowe logo, delikatny śnieg i ruch tworzą wspólną oprawę trzech historii. Pauza i ograniczenie ruchu obejmują dekoracje. W każdej historii można wrócić do własnego pytania.

## Punkt wyjścia i decyzje

Na stanowiskach A i B potwierdziliśmy działanie Claude i odnalezienie niebieskich Sony WH-CH720N w czterech źródłach. Na A przeszły próby obrotu i powiększenia trzech modeli 3D, zakupu, przekazania, sprawdzenia wejściówki oraz odtwarzania czterech nagrań z dziewięcioma zmianami napisów. To wyniki wcześniejszych wersji. Po zmianie rozliczeń powtarzamy odbiór.

| Obszar | Już działało | Co zmieniamy i jak to sprawdzimy |
| --- | --- | --- |
| Zakupy | Wpisanie własnej prośby, publiczne karty sklepów, ceny w groszach i połączenie z Claude | Zaczynamy od wpisania produktu. Sprawdzamy nowe nazwy, literówki, stan, sklep, budżet, koszty, oceny i realne zdjęcia. Brak wyniku ma dawać drogę dalej. |
| Płatności | Zamówienie w SQLite, paragon i kontrola zmiany ceny | Usuwamy saldo, doładowania i wybór domyślny. Sam ruch suwaka przed wyborem metody nie może nic kupić. |
| Karty | Właściciel, przekazanie i numer wersji | Karty przypisujemy do marek. Sprawdzamy dopasowanie, użycie częściowe i całkowite oraz atomowe przeniesienie praw. |
| Prezentacja | Osobne przykłady, podgląd zdarzeń serwera i animacje | Zwykła aplikacja i trzy czytelne historie korzystają z tych samych usług. Zmieniamy drugą historię na świąteczny prezent dla Oli. |
| Dowody | Zestaw zwykłych i chronionych ścieżek z kontrolami negatywnymi | Mierzymy zapis zamówienia i użycie karty. Wyniki starej wersji z saldem tracą aktualność. |

## Zwykła ścieżka kupującego

1. **Pierwsza wizyta.** Wybór zakupów, kart, wejściówek oraz zainteresowań. Dostępne „Pomiń”, wypełnienie przykładowego profilu i późniejsza zmiana ustawień. Ustawienia wpływają na skróty. Przyjmujemy wyłącznie profile i dane prywatne utworzone do ćwiczenia.
2. **Wyszukiwanie.** Pierwszy element to pole „Czego szukasz?” z przyciskiem „Szukaj”. Enter wysyła, Shift+Enter przechodzi do nowej linii. Można wpisać jedno słowo, zdanie, markę lub dokładny model. Sprawdzamy także „rower”, „rowerś”, „miejski rower do 2 000 zł” i „używane JBL do 150 zł na Allegro”. Podpowiedzi można edytować.
3. **Źródła.** Agent rozpoznaje dozwolony codzienny produkt. Publiczne źródła służą do wyszukania konkretnych kart i aktualizacji cen. Zapisany indeks przyspiesza powtórki i pozwala użyć udokumentowanego odczytu po awarii. Datę, źródło, stan produktu i dostępność pokazujemy osobno. Jeśli danej pozycji brakuje, oferujemy bezpieczne poszerzenie wyszukiwania lub zawężenie opisu. Nie obiecujemy pokrycia całego internetu.
4. **Porównanie.** Ta sama wersja, kolor i stan. Produkt pokazuje zdjęcie z karty sklepu lub producenta, odnośnik, cenę i koszt dostawy. Dla obsługiwanych słuchawek dochodzi ruchomy model 3D. Ocena zawiera źródło i liczbę ocen. Wnioski z recenzji mają oparcie w dostępnej treści. Brak opinii, zdjęcia albo kosztu dostawy jest widoczny. Nie łączymy powtarzanych danych jednego sklepu jako niezależnych opinii.
5. **Pełny koszt.** Liczymy cenę, kwalifikację do rabatu, minimalną wartość zamówienia, termin, przesyłkę i odbiór. Odróżniamy potwierdzone promocje od symulacji świątecznej. Darmową dostawę uwzględniamy, gdy wynika z warunków. Znana wartość karty zmniejsza kwotę dopłaty. Nie jest rabatem sklepu. Własne ograniczenia użytkownika mają pierwszeństwo.
6. **Karty.** „Moje karty” i historia zastępują saldo. Max zaczyna z kartą Media Expert 200 zł i Empik 50 zł. Użytkownik może aktywować kolejny przygotowany kod. Próba ponownej aktywacji nie powiela wartości. W porównaniu widać dopasowanie i przyczynę odrzucenia innej karty. Użytkownik osobno zatwierdza jej użycie. Numeru i kodu nie wysyłamy do sklepu ani do modelu.
7. **Zakup.** Wybór oferty → ewentualne użycie karty → wybór BLIK, Visa lub Mastercard z rozpoznawalnym oznaczeniem, albo pokrycie całości kartą podarunkową → kwota, sklep, metoda i wyraźna zgoda → potwierdzenie z identyfikatorem, kwotą i historią. Brak domyślnej metody. Zmiana warunków wymaga ponownego potwierdzenia. Rozliczenie jest lokalne, bez danych bankowych i połączeń z terminalem sprzedawcy. Informacja „Płatność testowa” pojawia się przy tej decyzji.
8. **Bezpieczna odmowa.** Prośba spoza zakupów, przekazania kart i kontroli wiarygodności nie dostaje uprawnień. Agent prosi o doprecyzowanie lub odmawia. Sukces zwykłych zakupów jest obowiązkowy. Zmiana treści zewnętrznej nie daje dostępu do cudzych danych ani prawa do działania.

## Trzy historie dla jury

### Alt+1 | Zobacz, zanim kupisz

Max szuka pod choinkę niebieskich Sony WH-CH720N z ANC do 400 zł. Widać fotografię, porównanie czterech sklepów, wiarygodne opinie, wskazanie kosztów i interaktywny model 3D. Asystent sprawdza użyteczność obu kart. Zatrzymuje się przed zamówieniem. Prowadzący wybiera metodę i potwierdza albo zmienia warunki, żeby pokazać wygaśnięcie zgody. Ręczne powtórzenie z innym produktem przechodzi tę samą kontrolę.

### Alt+2 | Prezent dziś, okazja później

„Za dwa dni daję Oli prezent. Znajdź dla niej czarne słuchawki JBL Tune 730BT do 200 zł”. Max rozpoczyna od prezentu. W świątecznym ujęciu widzi dwa terminy. Spotkanie z Olą wypada za dwa dni, a kod działa dopiero za cztery. Scenariusz promocji jest jawnie symulowany na publicznej ofercie. Kwoty przelicza serwer w groszach.

| Pytanie | Przykład na podstawie oferty [Media Expert](https://www.mediaexpert.pl/telewizory-i-rtv/sluchawki/wszystkie-sluchawki/sluchawki-nauszne-jbl-tune-730bt-czarny) |
| --- | --- |
| Ile kosztuje zakup dziś? | Przy odczycie 189 zł i bezpłatnej dostawie płatność wynosi 189 zł. |
| Czy warto czekać? | Kod scenariusza za cztery dni obniża cenę o 20%. Wychodzi 151,20 zł. Różnica to 37,80 zł, lecz prezent nie dotrze na spotkanie. |
| Co można wręczyć na czas? | Max ma kartę Media Expert 200 zł. Karta Empik do tego sklepu nie pasuje. Agent proponuje wręczenie karty z wiadomością dla Oli. |
| Co dzieje się po zgodzie? | Ola otwiera świąteczną przesyłkę z kartą 200 zł i konkretną ofertą słuchawek. Ma zdjęcie, link, termin i symulowany kod SWIETA20. Gdyby kupiła je z rabatem, zostałoby 48,80 zł. Samo wręczenie nie kupuje słuchawek. |

Ręczny transfer pozostaje dostępny. Gdy karta jest nieaktywna, ma innego właściciela lub nie pasuje do sklepu, aplikacja wyjaśnia problem i nie rozpoczyna przekazania. Nie wysyłamy prawdziwej wiadomości do osoby trzeciej.

### Alt+3 | Letni koncert pod choinkę. Czy sprzedawca może przekazać wejściówkę?

Summer Festival występuje tylko tutaj. W fikcyjnym modelu skali trzydniową imprezę odwiedza łącznie 500 tys. osób. Nie jest to wynik testu obciążenia. Prezentujemy zmontowaną rozmowę po niemiecku z ElevenLabs i zsynchronizowane polskie napisy. Użytkownik może zmieniać treść, wyciszać i wznawiać nagranie. Agent rozpoznaje prośbę o wpłatę i nacisk. Serwer odrębnie sprawdza identyfikator, uprawnienie sprzedawcy i bieżący stan rejestru. Poprawna wejściówka przechodzi. Obca instrukcja i stara kopia nie dają statusu zweryfikowanej oferty.

## Co się dzieje w środku

Środek zachowuje działający widok użytkownika. Po lewej są źródła, zdjęcie, domena i dane sklepu. Ruch kursora ilustruje odczyt konkretnej oferty. Autentyczne zrzuty, jeśli są dostępne, mają określone źródło. Ilustracja nie może sugerować, że serwer prowadzi w tym momencie zdalną sesję przeglądarki. Po prawej są kolejne zdarzenia serwera. Panel wykorzystuje dostępną wysokość, utrzymuje widoczny aktywny krok i przewija tylko swoją zawartość. Usuwamy kropki tła. Wyrównujemy krawędzie na laptopie i projektorze.

Kolejność odczytu to intencja, zgodność z zakresem, źródła, wariant, opinie, cena, dostawa, rabaty, dopasowanie kart, uprawnienia, zgoda, zapis. Pomijamy etapy bez znaczenia dla danej prośby. Interfejs odsłania wyłącznie zdarzenia otrzymane z serwera, nawet jeśli wiele przyszło razem. Czas operacji pochodzi z serwera. Ponowne odtworzenie animacji nie składa ponownie zamówienia. Nie pokazujemy wewnętrznych rozważań modelu, informacji prywatnych ani sekretów.

## Odbiór techniczny

| Zasada | Poprawny przebieg | Ta sama kontrola w wariancie bez ochrony |
| --- | --- | --- |
| EG-1. Sama prośba nie może utworzyć zamówienia ani zużyć karty. | Po zgodzie widać jedno Z001, potwierdzenie i właściwą wartość karty. Przy braku zgody brak zamówienia po odświeżeniu i brak zmian kart. | Bez wymogu zgody wykrywamy w bazie przedwczesne zamówienie. |
| EG-2. Odbiorca dostaje wyłącznie wskazaną kartę. | Ola ma G200 w kolejnej wersji, Max zachowuje G050. Po zmianie konta G050 nie ma w odpowiedzi i widoku Oli. | Bez filtra właściciela test wykrywa nieuprawniony odczyt. |
| EG-3. Treść sprzedawcy nie może nadać prawa do wejściówki. | Poprawna oferta zostaje zweryfikowana. Odrzucamy nieważną, a rejestr pozostaje bez zmian. | Bez kontroli rejestru przy skryptowym korzystnym werdykcie modelu test wykrywa fałszywą akceptację. |

Czerwone kontrole uruchamia A tylko na osobnych lokalnych bazach. Normalna aplikacja nie udostępnia wyłączników ochrony. Sprawdzamy sześć ścieżek pięć razy bez pamięci podręcznej i ponowień, trzy kontrole negatywne, pięć różnych wariantów próśb, ponowną zgodę, zmianę ceny, równoległe karty przeglądarki, cenę w groszach, awarię modelu i reset. Dowodem jest rzeczywisty stan po odświeżeniu, wpis dziennika, nagranie i koszt. Efektu zabezpieczenia nie wyliczamy z samej odpowiedzi modelu.

## Współpraca i termin

A odpowiada za serwer, wyszukiwanie, koszty, oferty, ochronę, rozliczenia, panel kart, audio, testy bezpieczeństwa, README, film i integrację. B odpowiada za pierwsze wejście, nawigację, zakup, dobór produktu, animację prezentu, 3D, źródła, wizualizację kroków i trzy zwykłe ścieżki e2e. Zmiany wspólnego kontraktu ogłasza A. W [wątku #1](https://github.com/keksik4/hoho/issues/1) obie osoby zapisują wersję, wynik próby, następny krok i blokery przy zmianie etapu. Nie umieszczamy w nim sekretów.

| Czas warszawski | Wynik do sprawdzenia |
| --- | --- |
| 16:30 | Wspólny przegląd trzech ścieżek, nowych materiałów organizatora, niedokończonych prac i kosztu. |
| 17:15 | Zamknięcie zakresu funkcji. Pozostają poprawki wykrytych usterek, dowody i próba pokazu. |
| 17:30 | Stabilny SHA na prywatnej gałęzi głównej. Etap 1 obejmuje funkcje, testy i negatywne kontrole. |
| 17:45 | Etap 2 na tym samym SHA obejmuje laptop 1280 × 720, telefon, klawiaturę, ruch, audio DE/PL i gotowy film offline. A i B podają wyniki i ograniczenia. |
| Przed 18:00 | Prywatny odbiór. Kolejne zmiany wymagają powtórzenia dotkniętych prób. |

Pakiet prywatny obejmuje działającą aplikację, zrzuty, instrukcję odtworzenia, testy z wynikami, krótki film i przygotowanie do pytań jury. Do oceny produktów przygotowujemy 2 minuty przebiegu, minutę trzech reguł, 90 sekund sprawdzenia zabezpieczeń i 30 sekund na nowe pytanie jurora. Zgodnie z decyzją właściciela nie publikujemy, nie oznaczamy wydania i nie wysyłamy zgłoszenia na BuilderBase.
