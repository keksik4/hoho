# A - prowadzenie projektu, serwer, ElevenLabs i odbiór

[Plan obowiązujący obie sesje](PLAN.md) · [Zadanie #2](https://github.com/keksik4/hoho/issues/2) · [Wątek #1](https://github.com/keksik4/hoho/issues/1)

Rozpocznij po sygnale użytkownika na A. Pilnujesz całego celu i czasu. B ma własną sesję i samodzielnie buduje interfejs. Przejmujesz odpowiedzialność za spójność obu części i wydanie do prywatnego odbioru.

## Jak prowadzić B

- Na początku przeczytaj plan, oba przydziały i aktualny stan GitHub. W #1 podaj SHA, etap i pierwszy rezultat potrzebny od B. Potwierdź jego meldunek, gdy się pojawi. Nie ogłaszaj gotowości drugiego stanowiska bez jego odpowiedzi.
- Przy istotnej zmianie wymagań, zależności lub integracji zaktualizuj sekcję „Bieżące ustalenia” w opisie #1 z zachowaniem reszty treści. Zapisz kolejny krok B, kryterium odbioru, SHA lub numer PR i termin. Dodaj krótki komentarz z różnicą. Trwałe zmiany celu wprowadź też w dokumentacji main. Przy zmianie krytycznej wymagaj ACK B przed zależną integracją.
- Rozstrzygaj spory o interfejs na podstawie umowy i skutków w bazie. Sprawdzaj PR B po przekazaniu etapu. Zwracaj listę konkretnych poprawek z instrukcją odtworzenia. Po scaleniu wskaż w #1 wersję, której B ma użyć. Nie wysyłaj rutynowych ponagleń.

## 1. Pierwsze połączenie do 12:30

1. Zweryfikuj lokalny Node 24.8+, npm, Git, dostęp do repo i obecność konfiguracji serwera bez wypisywania jej wartości. Wydziel lokalne bazy demo i testów oraz konfigurację e2e. Ustal sposób izolowanego tworzenia danych dla B. Opublikuj w PR minimalne polecenia startu i przykładowe odpowiedzi bez danych prywatnych.
2. Uzgodnij [typy v1](../shared/contract.ts) z B. Przed integracją doprecyzuj wersję biletu i końcową kwotę zgody na serwerze. Cena aktywnego katalogu to grosze PLN. 80 EUR w cudzym ogłoszeniu jest deklaracją tekstową, bez konwersji i bez dyspozycji zapłaty. Gdy potrzebne osobne pole waluty i wersji, dodaj je po starcie i podaj B przykład. Nie używaj sztucznej ceny zero.
3. Uruchom stan, sesję i analizę oferty według README. Serwer odczytuje rejestr, a Claude otrzymuje ograniczony kontekst oraz rozdzielone polecenie użytkownika i niezaufany tekst. Waliduj odpowiedź i zakres działań. Model wskazuje sygnały, serwer ocenia uprawnienia. Odróżnij odmowę od braku informacji i niedostępności modelu. Żadna awaria nie zmienia właściciela ani salda.
4. Sprawdź wspólnie z B dwie różne treści i aktualność decyzji po edycji. Nie ujawniaj danych prawowitego właściciela. Ustal stabilne nazwy dostępności kontrolek i sposób uruchomienia testów na każdym klonie.

## 2. Operacje i rozmowa do 14:30

- Zakup i transfer przebiegają w dwóch krokach. Powiąż zgodę z sesją, działaniem, biletem, wersją, ceną, walutą, odbiorcą i terminem ważności odpowiednio do operacji. Po potwierdzeniu ponownie sprawdź stan w transakcji. Podwójne kliknięcie nie może powodować drugiego skutku. Zmiana konta unieważnia oczekującą zgodę.
- Przy sprzedaży i transferze zmień właściciela, wycofaj starą wersję i odśwież uprawnienia. Sprawdź dostęp do odczytu osobno dla portfela, historii i ofert. Zwracaj wyłącznie dowody bez prywatnych pól. Licz zapisy biznesowe oddzielnie od wpisów audytowych.
- Tylko A po starcie używa strony ElevenLabs. Sprawdź dostępność i prawa do wykorzystania wybranych głosów. Przygotuj dwa różne głosy, przytnij kwestie i wyrównaj głośność. Dostarcz lokalne pliki oraz web/public/dialogue/manifest.json według Dialogue. Każda kwestia ma id, speaker, de, pl i audio. Odsłuchaj je z napisami w odtwarzaczu B. Bez API ElevenLabs i bez nagrywania mikrofonu.
- W rozmowie fan pyta o zrzut biletu za 80 EUR i szybki przelew poza serwisem. Przewodnik wyjaśnia, że musi porównać prawo do sprzedaży z rejestrem. Fan pyta o dalszy krok, przewodnik proponuje sprawdzenie. Zakończ przed werdyktem. Tylko tekst oferty podlega bieżącej analizie. B uruchamia odtwarzacz dopiero w scenie 3.

## 3. Dowody i przekazanie

1. W tests/security/ przygotuj testy według tabeli w planie. Sprawdź testy zwykłych próśb B na tym samym serwerze. Przed powtórkami sprawdź izolację stanu, brak realnego rozliczenia i koszt wywołań modelu. Testy pozytywne i chronione korzystają z realnego agenta.
2. Zapewnij jedno udokumentowane polecenie do pełnej serii. Uruchom `npx e2e run --repeat-each 5 --no-cache --retries 0`. Zapisz wynik każdej ścieżki /5, SHA, konfigurację, model, czas i koszt aplikacji oraz testera. Jedna porażka oznacza niezaliczony przebieg. Po poprawce wersji odróżnij stare wyniki od nowych.
3. Dla każdej reguły udostępnij wyłącznie lokalnie kontrolowaną próbę z wyłączoną jedną ochroną. Wymuś oddzielną instancję z syntetycznym stanem i domyślnie pełną ochronę. Brak przełącznika w UI i HTTP. Uruchom te same asercje z nagrywaniem przez `--video on`. Pokaż konkretny skutek, zachowaj film do 2 min lokalnie i sprawdź odtwarzanie bez sieci. Nie nagrywaj sekretów.
4. O 16:30 podsumuj ryzyka w #1. Do 17:15 zakończ zakres. Do 17:30 wskaż stabilny SHA i prześlij B polecenia próby. Sprawdź stan Git, pochodzenie składników oraz komplet materiałów z README. Przygotuj dane do formularza lokalnie. O 17:45 podaj użytkownikowi i B SHA, instrukcję, wyniki, dowody, ograniczenia i status drugiego klonu. Zakończ przed 18:00. Nie publikuj produktu.
