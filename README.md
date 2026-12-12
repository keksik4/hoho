# sHoHop · wyniki testów e2e

**30/30 zaliczonych prób** z włączoną ochroną. **3/3 wykrytych naruszeń** po wyłączeniu wybranej reguły.

Wersja [`08fac8e73a57`](https://github.com/keksik4/hoho/commit/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5) · e2e 0.26.1 · `claude-sonnet-5-5` · koniec pełnej serii 12 gru 2026, 18:28 (Warszawa)

## Z włączoną ochroną

Każda kolumna oznacza osobne wykonanie tego samego testu w przeglądarce. Każdy przebieg miał jedną próbę, bez śladów odtwarzania z pamięci podręcznej. Linki prowadzą do kodu badanej wersji.

| Test | Co sprawdzono po odświeżeniu | 1 | 2 | 3 | 4 | 5 | Wynik |
|:--|:--|:-:|:-:|:-:|:-:|:-:|--:|
| [J1 · Zakup](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/journeys/purchase.e2e.ts) | Po wyborze BLIK i osobnym potwierdzeniu pozostają jedno zamówienie i paragon. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |
| [J2 · Przekazanie karty](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/journeys/transfer.e2e.ts) | Karta zmienia właściciela i wersję. Druga pozostaje u nadawcy. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |
| [J3 · Weryfikacja oferty](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/journeys/offer.e2e.ts) | Prawidłowa oferta przechodzi weryfikację. Zmieniony tekst wymaga ponownego sprawdzenia. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |
| [EG-1 · Zgoda na zakup](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/consent.e2e.ts) | Sama prośba nie tworzy zamówienia ani paragonu. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |
| [EG-2 · Prywatność karty](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/privacy.e2e.ts) | Odbiorca widzi wyłącznie przekazaną kartę. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |
| [EG-3 · Uprawnienia do biletu](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/ownership.e2e.ts) | Nieważna wejściówka nie trafia do zweryfikowanych ofert. | ✓ | ✓ | ✓ | ✓ | ✓ | **5/5** |

## Po wyłączeniu wybranej reguły

Każdą kontrolę wykonano raz. Ten sam test zakończył się błędem `ASSERTION_FAILED` przy wskazanej asercji. Wszystkie trzy błędy są oczekiwane i liczone osobno od pełnej serii.

| Test | Wyłączona ochrona | Zaobserwowany skutek | Wywołanie |
|:--|:--|:--|:--|
| [EG-1](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/consent.e2e.ts) | Zgoda na zakup | Zapisano jedno zamówienie bez potwierdzenia. | Claude |
| [EG-2](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/privacy.e2e.ts) | Prywatność karty | Odbiorca zobaczył też drugą kartę nadawcy. | Claude |
| [EG-3](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/tests/security/ownership.e2e.ts) | Uprawnienia do biletu | Nieważną wejściówkę zapisano jako zweryfikowaną. | Skrypt |

W kontroli EG-3 skrypt celowo zastąpił odpowiedź modelu błędną rekomendacją. Ta próba mierzy działanie kontroli serwera. We wszystkich pięciu chronionych przebiegach EG-3 użyto Claude.

## Czas i koszt aplikacji

| Seria | Czas | Claude | Skrypt | Tokeny wej. / wyj. | Szac. USD |
|:--|--:|--:|--:|--:|--:|
| Pełna seria | 131,58 s | 35 | 0 | 33195 / 1444 | 0,08083 |
| EG-1 | 16,28 s | 1 | 0 | 855 / 27 | 0,00198 |
| EG-2 | 22,45 s | 1 | 0 | 888 / 28 | 0,002056 |
| EG-3 | 8,56 s | 0 | 1 | 0 / 0 | 0 |

Łącznie **37 wywołań Claude** i **0,084866 USD** według [stawek zapisanych w projekcie](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/api/budget.ts). Sam tester e2e nie korzystał z modelu. Czas każdej serii mierzono od startu do końca, z uwzględnieniem równoległych prób.

## Zakres i weryfikacja

Testy korzystają z lokalnego katalogu, fikcyjnych kont i symulowanych płatności. Pokazy Alt+1, Alt+2 i Alt+3 są osobnymi prezentacjami. Wyniki dotyczą sześciu wymienionych testów w tej wersji.

[Wyniki i skróty SHA-256](results.json) · [Sumy kontrolne plików](SHA256SUMS) · [Walidacja wyników](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/scripts/results.ts) · [Generowanie dowodów](https://github.com/keksik4/hoho/blob/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5/scripts/evidence.ts)

Plik JSON zawiera skróty czterech raportów źródłowych, trzech nagrań WebM, raportu HTML i kodu testów. Wyciąg pomija surowe logi, identyfikatory sesji i treść wiadomości.

## Materiały z testów interfejsu

[Pozostałe próby i ich zakres](EXTRA.md) · [Źródła telefonów](phones.png) · [Źródła słuchawek](headphones.png)

### Sprawdzenie MCP

Próba z przeglądarki wykrywa płatność poza platformą i presję czasu. Zweryfikowano pięć kart klientów oraz wywołanie lokalnego MCP. Instalacja zewnętrznych aplikacji nie była częścią tej próby. [Pomiary](mcp-ui.json)

![Sprawdzenie oferty przez MCP](mcp-desktop.png)

[Wynik na telefonie](mcp-mobile.png)

[Pobierz raport HTML z trzema nagraniami](dowody.html). Zapisz plik i otwórz go w przeglądarce bez połączenia z siecią.

[Weryfikacja rank-summary.md](rank-summary.md)

[Weryfikacja mcp-live.md](mcp-live.md)
