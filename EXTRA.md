# sHoHop · dodatkowe testy

12 grudnia 2026 r. · lokalne kopie robocze · fikcyjne konta i płatności

Poniższe próby uzupełniają serię konkursową. Pochodzą z kolejnych wersji aplikacji, więc ich wyników nie doliczamy do serii 6 × 5 ani do trzech kontroli z wyłączoną ochroną. Ceny i liczby ofert opisują katalog w chwili testu.

## QA17 · e2e 0.26.1 w Chromium

Każda seria obejmuje tylko wykonane testy. Niektóre scenariusze powtarzano po zmianach.

| Seria | Wynik | Co sprawdzono |
|---|---:|---|
| Samouczek, ranking, rozmowa | 3/3 | Sonnet 5.5. Na ekranie 390 × 844 po osobnym potwierdzeniu BLIK powstał paragon za plecak. Po odświeżeniu był dostępny w historii. W Alt+3 odtworzono siedem polskich kwestii i odrzucono nieważną ofertę biletu. |
| Po zmianie kuponów | 2/2 | Samouczek i rozróżnienie zapytań o najlepszy i najtańszy telefon, także bez symbolu waluty. |
| Filtry telefonów | 4/4 | Przy limicie 3000 zł katalog zwrócił 14 modeli 5G z co najmniej 256 GB pamięci oraz 10 modeli 5G z 12 GB RAM. Cechy sprawdzono dla każdego wyniku. |
| Źródła ofert | 2/2 | Przy limicie 3000 zł telefony dały 23 produkty w budżecie na 30 ofert, słuchawki 48 produktów na 62 oferty. Sprawdzono liczniki, logotypy i przewijanie listy sklepów. |

W trzech ostatnich seriach działał lokalny klasyfikator. Przy słuchawkach zauważono rozbieżność między 48 dopasowaniami i etykietą „Pokaż wszystkie (30)”. Test rozmowy sprawdzał postęp odtwarzania i tekst w przeglądarce. Nie mierzył dźwięku z głośników.

## Playwright · widok zakupów

W widokach 1280 × 780 i 390 × 844 sprawdzono wybór telefonu, wymóg zgody, potwierdzenie, paragon i historię. Samsung Galaxy S25 kosztował 2799 zł. Z karty podarunkowej pobrano 200 zł, do dopłaty zostało 2599 zł. To oddzielna kontrola interfejsu bez transakcji sklepowej.

## MCP · próba integracyjna

Klient MCP SDK 1.30.1 połączył się z izolowanym serwerem przez Streamable HTTP. Serwer udostępnił trzy narzędzia do odczytu. Przed próbą i po niej baza miała zero zmian i zero sesji sklepu. Wykorzystano lokalne dane, bez zapytań zewnętrznych. Próba nie obejmowała instalacji wtyczki w Codex.

| Narzędzie | Wynik |
|---|---|
| `check_offer` | Wykryto presję czasu i żądanie zapłaty poza platformą. |
| `find_gifts` | Niebieskie Sony WH-CH720N do 400 zł. Jedna oferta z RTV EURO AGD za 249 zł z bezpłatną dostawą. |
| `find_events` | Wskazano stronę organizatora festiwalu w Gdyni. Znalezienie wydarzenia nie potwierdza ważności biletu. |

## Jak sprawdzić samodzielnie

1. Po instalacji zależności w wersji aplikacji uruchom `npm run build` i `npm run demo`. Wybierz lokalny tryb bez klucza API.
2. Porównaj „Najlepszy telefon do 3000 zł” i „Najtańszy telefon do 3000 zł”. W QA17 pierwsze miejsca zajęły odpowiednio Samsung Galaxy S25 za 2799 zł i Oscal FLAT 3C Mini za 379 zł. Wpisz „Słuchawki do 3000 zł” i otwórz zestawienie sklepów.
3. Dla MCP wybierz „Połącz z agentem” i „Uruchom test”. Osobne testy kontraktu uruchomisz poleceniem `node --test tests/unit/mcp.test.ts`. Pełna próba QA17 korzystała z dodatkowych skryptów roboczych.
