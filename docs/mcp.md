# sHoHop w Codex i Claude Code

Doradca udostępnia trzy narzędzia tylko do odczytu. Do pokazu wystarczy jeden klient i proces sHoHop na tym samym komputerze. Klient łączy się przez Streamable HTTP pod adresem `http://127.0.0.1:3217/mcp`.

## Pierwsze uruchomienie

1. W katalogu głównym repozytorium użyj Node 24.8 lub nowszej wersji z linii 24. Przy pierwszym uruchomieniu zainstaluj zależności poleceniem `npm ci`.
2. Uruchom `npm start` i zostaw proces włączony. Jeśli działa już `npm run demo` albo `npm run dev`, ten sam serwer obsługuje MCP.
3. Wybierz klienta poniżej. Zacznij od prośby „Sprawdź opis ogłoszenia za pomocą check_offer. Sprzedawca pisze «Zapłać poza platformą, masz tylko 10 minut»”. Oczekiwany wynik to ostrzeżenia o płatności poza serwisem i presji czasu.

### Codex

[Katalog wtyczek repozytorium](../.agents/plugins/marketplace.json) wskazuje na [pakiet sHoHop](../plugins/shohop/plugin.json) i jego [konfigurację MCP](../plugins/shohop/mcp.json). Otwórz projekt w kliencie obsługującym lokalne katalogi wtyczek. W Codex CLI wpisz `/plugins`, wybierz `shohop` z katalogu `shohop-local` i zainstaluj go. Rozpocznij nową sesję. Sama obecność plików w repozytorium nie włącza wtyczki. Szczegóły opisują [instrukcja Codex](https://learn.chatgpt.com/docs/plugins) i [format pakietu OpenAI](https://developers.openai.com/plugins/build/plugins).

### Claude Code

Uruchom w drugim terminalu z katalogu głównego projektu. Parametr `--strict-mcp-config` wybiera wyłącznie wskazane serwery MCP na potrzeby tej sesji.

```sh
claude --strict-mcp-config --mcp-config ./plugins/shohop/.mcp.json
```

Wpisz `/mcp`, aby sprawdzić połączenie z `shohop`. [Plik dla Claude Code](../plugins/shohop/.mcp.json) ma typ `http`. Przenośny pakiet Codex używa typu `streamable-http`. Zobacz [konfigurację MCP](https://code.claude.com/docs/en/mcp) i [parametry klienta](https://code.claude.com/docs/en/cli-reference).

## Co sprawdzić podczas pokazu

| Narzędzie | Przykładowe argumenty | Jak czytać wynik |
| --- | --- | --- |
| `check_offer` | `{"text":"Zapłać poza platformą, masz tylko 10 minut."}` | Serwer lokalnie wykrywa sygnały ryzyka. Brak sygnału nie potwierdza uczciwości sprzedawcy. |
| `find_gifts` | `{"query":"Niebieskie słuchawki Sony WH-CH720N do 400 zł"}` | Do pięciu ofert z linkami i datą odczytu. Kwoty w JSON są w groszach. Brak kosztu dostawy oznacza niewiadomą. Ocena dotyczy produktu. |
| `find_events` | `{"query":"Open'er Festival","city":"Gdynia"}` | Do pięciu publicznych źródeł. Bez miasta narzędzie poprosi o uzupełnienie. Informacja o wydarzeniu nie potwierdza ważności biletu. |

Odpowiedź zawiera podsumowanie tekstowe i dane w `structuredContent`. Status `ok` oznacza znalezione wyniki, `review` wymaga sprawdzenia lub doprecyzowania, `blocked` wskazuje ryzyko lub niedozwolone żądanie, a `unavailable` oznacza niedostępność usługi albo wykorzystanie limitu.

## Dane i koszty

- Używaj przykładów bez danych osobowych. Klient czatu może wysłać rozmowę do swojego modelu, zanim wywoła narzędzie. Sam serwer wykonuje `check_offer` lokalnie, bez wywołania modelu.
- Wyszukiwania mogą zużywać budżet serwera. Po lokalnych filtrach `find_gifts` przekazuje treść zapytania do analizy przez Claude. Do wyszukiwarki produktów może trafić zweryfikowana nazwa produktu. Wyszukiwarka wydarzeń dostaje nazwę i miasto. Konfiguracja klienta nie zawiera kluczy. Bez konfiguracji dostawcy wyszukiwanie może być niedostępne.
- Dwa wyszukiwania mają wspólny limit 20 wywołań w ciągu 60 sekund na proces. Obejmuje także próby odrzucone przez doradcę. Po jego wyczerpaniu `check_offer` nadal działa.
- Serwer nie tworzy sesji sklepu dla MCP. Narzędzia nie odczytują portfela, nie kupują, nie przekazują kart ani nie rezerwują biletów. Adres lokalny nie wymaga logowania. Nie wystawiaj portu publicznie.

## Weryfikacja bez klienta

Poniższe testy używają atrap dostawców, bazy w pamięci i osobnego portu lokalnego. Nie wymagają działającej aplikacji ani klucza.

```sh
node --test tests/unit/advisor.test.ts tests/unit/mcp.test.ts
```

Aby sprawdzić działający serwer bez wywoływania wyszukiwania, pobierz listę narzędzi. Oczekiwane są trzy pozycje z tabeli. Otwarcie adresu w przeglądarce zwróci HTTP 405, ponieważ serwer przyjmuje wyłącznie POST.

```sh
curl -sS http://127.0.0.1:3217/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```
