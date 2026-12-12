# Encore Guard · obraz, interakcje i licencje

Na pierwszym planie jest decyzja o pieniądzach, dostępie lub sprawdzeniu cudzej wiadomości. Wspólny motyw to bilet i jego odcinek. Dane na odcinku pokazują aktywny portfel. Wzór na rozwiniętym bilecie jest ozdobny i nie zawiera kodu wejścia. Skala 3 dni / 500 tys. odwiedzin to założenie pokazu. Nie jest wynikiem pomiaru ani deklaracją wdrożenia.

## Własne elementy

Panorama, tramwaj, kasa, postacie, znak biletu i litery na scenie powstały w projekcie w SVG, React i CSS. Dalszy plan przesuwa się wolniej od postaci. Na pierwszym przystanku liczy się pełny koszt. Na drugim zmienia się właściciel, a na trzecim porównujemy ofertę z rejestrem. Tylko odpowiedź serwera z potwierdzonym skutkiem i odczyt portfela uruchamiają lot biletu. Animacje można zatrzymać. Systemowa preferencja ograniczonego ruchu ma pierwszeństwo. Ikony, tekst decyzji i kwoty pozostają czytelne bez koloru i dźwięku.

## Źródła wzorców

- [Portfolio Keksika](https://keksik.keksik-4.chatgpt.site/) podsunęło paletę, granatowy kontur i podróż przez miasto. Nie przenosiliśmy cudzych logotypów, wydarzeń, zdjęć ani ilustracji.
- Układ z dużą sceną i bocznym panelem akcji nawiązuje do [Poland.gg](https://poland.gg/) i [NoiceSS](https://noicess.fun/). Ruch odcinka biletu, suwak limitu i odtwarzacz nawiązują do interakcji w [Bencho](https://bencho.dev/). Podpowiedzi przy ikonach działają także przy obsłudze klawiaturą, jak w [basecn](https://basecn.dev/docs/components/tooltip).
- W przeglądach typografii i aplikacji wykorzystaliśmy [Refero](https://refero.design/), [DesignMD Supply](https://www.designmd.supply/), [Design.md Store](https://designmd-store.com/), [CollectUI](https://collectui.com/), [Designeer](https://designeer.xyz/components), [Inspora](https://www.inspora.design/), [what_da_hack](https://whatdahack.pl/) i [ObsidianUI](https://www.obsidianui.dev/). Duży napis, zwięzłe nagłówki, wizualna odpowiedź przycisku i akcenty kolorystyczne są naszym opracowaniem. Bez pobierania kodu, plików DESIGN.md czy grafik z tych galerii.

## Kod zewnętrzny i prawa

[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) · MIT · Bilal Abdullah Gürşen. Źródło z [rejestru komponentów](https://liquidglass.onemorethink.dev/r/liquid-glass.json) z 12.12.2026. W [web/src/glass](../web/src/glass) używamy funkcji stepSpring z controls/glass/physics.ts oraz adaptacji [Tabs](https://liquidglass.onemorethink.dev/docs/tabs), [Action Button](https://liquidglass.onemorethink.dev/docs/action-button) i [Slide to Confirm](https://liquidglass.onemorethink.dev/docs/slide-to-confirm). Zachowaliśmy ruch soczewki, zmianę etykiety litera po literze i przeciąganie uchwytu z przechwyceniem wskaźnika. Wymagamy puszczenia przy końcu suwaka. Szybkie muśnięcie nie potwierdza. Obok jest zwykły przycisk. Adaptacja działa na React i CSS bez dołączania silnika WebGL, Tailwind ani UI SDK. Dialog, informacje o błędach i historię napisaliśmy samodzielnie.

| Składnik | Zakres | Licencja |
| --- | --- | --- |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | Nagłówki i litery na scenie, lokalne pliki przez Fontsource | SIL OFL 1.1 |
| [DM Sans](https://github.com/googlefonts/dm-fonts) | Etykiety i tekst, lokalne pliki przez Fontsource | SIL OFL 1.1 |
| [Lucide](https://lucide.dev/) | Ikony interfejsu z lucide-react | ISC oraz MIT dla ikon z Feather |
| [React](https://github.com/facebook/react) | React, React DOM, Scheduler | MIT |

Wersje zależności zapisano w [web/package-lock.json](../web/package-lock.json). Kopie licencji i informacji o prawach są w [pliku NOTICE](../web/public/NOTICE.txt). Fonty, grafiki i rozmowa są lokalne. [Odrębne warunki nagrań ElevenLabs](../web/public/dialogue/NOTICE.txt) dotyczą wyłącznie niekomercyjnej demonstracji. Odtwarzacz synchronizuje podane przez A napisy z czasem klipów i włącza kolejną wypowiedź po zdarzeniu ended. Samo odtworzenie nie wysyła zapytania do agenta.
