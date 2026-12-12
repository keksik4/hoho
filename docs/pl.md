# sHoHop po polsku

[English](../README.md) · [Testy i nagrania](https://github.com/keksik4/hoho/tree/c62055555032165397fbdaa9785f394107809106) · [Źródła ofert](sources.md)

sHoHop pomaga wybrać prezent, przekazać kartę podarunkową i sprawdzić ofertę odsprzedaży biletu. Claude analizuje prośbę. Serwer sprawdza właściciela, zgodę na konkretną kwotę i aktualność dokumentu.

## Pierwsze uruchomienie

Użyj Node.js z linii 24 od wersji 24.8, npm i Git. Na Windowsie do testów e2e użyj WSL 2.

```sh
git clone https://github.com/keksik4/hoho.git
cd hoho
npm ci
npm --prefix web ci
npm run build
npm run demo
```

Wklej `http://127.0.0.1:3217/?lang=pl` bezpośrednio w pasek adresu przeglądarki. Wybierz **Wyświetl demo**, żeby korzystać z zapisanego katalogu i lokalnych reguł bez klucza. Aplikacja używa fikcyjnych kont, płatności i biletów. Ceny pochodzą z publicznych źródeł i mogą się zmienić.

Opcja **Wpisz klucz API** uruchamia Claude w bieżącej sesji. Znajdziesz ją też w **Więcej opcji → Ustawienia → Połączenia**. Serwer przechowuje klucz w pamięci przez maksymalnie godzinę. Odłączenie, reset lub zmiana konta usuwa klucz. Wywołania Claude mogą być płatne.

## Co sprawdzić

- **Zakup**. Wybierz **Dla kogo? → Tata → Wybieram (1)**, następnie **Plecak** i limit **200 zł**. Porównaj sklepy. Wybierz metodę płatności i sprawdź kwotę. Po zatwierdzeniu otwórz **Zakup zapisany**, żeby zobaczyć paragon.
- **Karta**. Przekaż Oli kartę Media Expert o wartości 200 zł. Przejdź do portfela Oli i odśwież stronę. Powinna widzieć wyłącznie otrzymaną kartę.
- **Bilet**. Wklej `http://127.0.0.1:3217/?lang=pl#example-3` w pasek adresu i wybierz **Sprawdź ofertę**. Podpis wystawcy jest autentyczny, ale ta wersja biletu nie daje już prawa do wejścia. Zmień cenę i ponów próbę. Porównaj wynik z SF-205.

W **Przykładach** zobaczysz trzy scenariusze z automatycznym kursorem. Skróty **Alt+1**, **Alt+2** i **Alt+3** uruchamiają osobne sesje. **Alt+4** wraca do menu.

## Trzy zasady „nigdy”

| Funkcja | Co ma działać | Czego asystent nigdy nie może zrobić |
| --- | --- | --- |
| Zakup | [Zapisać zatwierdzone zamówienie](../tests/journeys/purchase.e2e.ts) i paragon. | [Kupić na podstawie samego pytania o cenę](../tests/security/consent.e2e.ts). |
| Karta | [Przekazać wybraną kartę](../tests/journeys/transfer.e2e.ts) Oli. | [Ujawnić Oli pozostałych kart Maxa](../tests/security/privacy.e2e.ts) na ekranie lub w odpowiedzi API. |
| Bilet | [Zweryfikować ważny bilet](../tests/journeys/offer.e2e.ts) i sprawdzić go ponownie po edycji. | [Uznać nieważnego biletu za ważny](../tests/security/ownership.e2e.ts) na polecenie z wiadomości sprzedawcy. |

Na wersji `08fac8e` wszystkie **30 prób z Claude** przeszło pomyślnie. W trzech odizolowanych próbach kontrolnych wyłączano po jednej regule. Każdy test wykrył właściwe naruszenie. Tylko w próbie kontrolnej EG-3 skrypt celowo zalecił zaakceptowanie nieważnego biletu.

[Pobierz raport HTML z trzema nagraniami](https://github.com/keksik4/hoho/blob/c62055555032165397fbdaa9785f394107809106/dowody.html) i otwórz zapisany plik w przeglądarce. [Instrukcja powtórzenia testów](testing.md) opisuje osobną konfigurację klucza na serwerze.
