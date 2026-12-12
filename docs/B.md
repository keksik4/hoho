# B - interfejs, zwykłe ścieżki i próba prezentacji

[Plan obowiązujący obie sesje](PLAN.md) · [Zadanie #3](https://github.com/keksik4/hoho/issues/3) · [Wątek #1](https://github.com/keksik4/hoho/issues/1)

Rozpocznij po sygnale użytkownika na B. A prowadzi integrację, odpowiada za serwer, kontrakt, nagrania i decyzje wspólne. Masz samodzielnie doprowadzić web/ i tests/journeys/ do odbioru. Nie czekaj na kopiowanie wiadomości przez użytkownika.

## Jak odnawiać kontekst

Przy starcie, wznowieniu sesji, zmianie etapu i po scaleniu pobierz origin/main, przeczytaj „Bieżące ustalenia” oraz ostatnie komentarze w #1, sprawdź swój PR i zmiany w dokumentacji oraz shared/contract.ts. Po utracie kontekstu wróć też do AGENTS.md i pełnego planu. Odpowiedz na nowe ustalenie A w #1 przez ACK, podaj aktualny SHA i następny krok. Nie zakładaj, że pamięć czatów jest współdzielona. Bez cyklicznego sprawdzania.

Po przekazaniu etapu zostaw w opisie PR krótki zapis do wznowienia pracy - baza, wykonany zakres, sprawdzony wynik, ostatnia decyzja A, otwarta zależność i następne zadanie. Gdy polecenie jest sprzeczne z celem użytkownika lub bezpieczeństwem, zgłoś to A, a pozostałe prace prowadź dalej.

## 1. Integracja do 12:30

- Sprawdź dostęp do repozytorium i uzupełnij brakujące narzędzia ze standardowych źródeł. Pracuj na feat/demo, w web/ użyj React, Vite i TypeScript strict z własnym plikiem lock. Użyj proxy i typów z README. Jeśli potrzebujesz Claude lokalnie, uruchom serwer A z własną lokalną konfiguracją serwerową. Żadnego klucza w paczce klienta.
- Zbuduj pierwsze działające połączenie dla edytowalnej oferty. Do czasu dostępności API wolno użyć jawnie oznaczonego podglądu danych fikcyjnych. Wyłącz go w ścieżce odbiorowej. Przy edycji wyczyść starą ocenę. Ignoruj spóźnioną odpowiedź dla poprzedniego tekstu. Pokaż oczekiwanie, sygnały, decyzję, brak danych oraz awarię z możliwością powtórzenia. Nie generuj werdyktu w interfejsie.
- Podaj A w PR kroki uruchomienia i weryfikacji. Pierwsza integracja dotyczy analizy tekstu. Kolejność występu pozostaje zgodna z README.

## 2. Pełny pokaz do 14:30

1. **Kasa.** Max wybiera limit i widzi kwotę z opłatami. Pokaż osobne zatwierdzenie oraz anulowanie. Po potwierdzonym zakupie animuj przejście T200 do portfela i zmianę salda. Przy zmianie ceny wymagaj nowej propozycji.
2. **Przekazanie.** Pokaż odbiorcę, skutek i cofnięcie przed potwierdzeniem. Po odpowiedzi z serwera pokaż nowy stan obu portfeli w oddzielnych sesjach. Usuń poprzednie dane po zmianie osoby. Sprawdź odświeżenie. Wróć do Maxa przed finałem.
3. **Finał z ElevenLabs.** Odtwórz lokalne pliki A z /dialogue/manifest.json. Napisy DE i PL zmieniają się razem z kwestią. Zapewnij pauzę, wznowienie, wyciszenie, powtórkę i wariant tekstowy. Jawnie oznacz nagranie demonstracyjne. Na końcu udostępnij edytowalny cytat sprzedawcy i sprawdzenie na żywo. Wyróżnij konkretną rozbieżność rejestru bez danych Oli. Nie wywołuj ElevenLabs, nie twórz głosów ani kluczy.

Przeprowadź widza przez autorską panoramę festiwalu w stylu [portfolio](https://keksik.keksik-4.chatgpt.site/). Tramwaj, kasa i scena łączą trzy momenty. Działania i rozmowa mają czytelne reakcje. Przyciski i napisy pozostają czytelne na projektorze. Zasady ruchu i [Liquid Glass](https://liquidglass.onemorethink.dev/) są w README. W docs/visual.md zapisz adres, licencję i zakres faktycznie użytych elementów. Nowe inspiracje z X oceniaj pod kątem użyteczności i praw. Brakujące elementy wykonaj samodzielnie.

## 3. Weryfikacja i odbiór

- Przygotuj w tests/journeys/ oddzielne testy zakupu po zgodzie, przekazania własnego biletu i potwierdzenia aktualnej oferty na świeżym stanie. Użyj izolacji uzgodnionej z A. Sprawdź rzeczywiste skutki po odświeżeniu i wynik przy zmienionym tekście. Nie zapisuj na stałe oczekiwanych odpowiedzi modelu. Przekaż A wyniki wraz z SHA.
- Sprawdź 1440 × 900, 1280 × 720 i telefon, nawigację klawiaturą, ograniczony ruch, wyciszony dźwięk, długie polskie i niemieckie napisy, błędy konsoli i brakujące zasoby. Decyzja i następny krok muszą być czytelne bez dźwięku i koloru.
- W docs/demo.md opisz kolejność kliknięć, stan startowy i reset. Przećwicz 120 s produktu, 60 s reguł, 90 s testów na żywo, 30 s dla jurora. Przygotuj skrót finałowy na 3 min. Pokaż szkodę, działający produkt i propozycję pierwszego pilotażu, bez deklarowania wdrożenia u prawdziwego partnera.
- O 16:30 przeczytaj odprawę w #1. Podaj wyniki, blokady oraz plan ich usunięcia. Do 17:15 zamknij zakres i przekaż PR do integracji. O 17:30 pobierz wskazany przez A SHA main, sprawdź instrukcję startu, pełny pokaz i reset. Do 17:45 zapisz wynik w #1. Nie scalaj własnych PR. Zakończ pracę autonomiczną przed 18:00. Bez publikacji i zgłoszenia.
