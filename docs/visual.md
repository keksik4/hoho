# Encore Guard · źródła obrazu i interakcji

Panorama Neon Park to własna ilustracja wektorowa. Komponenty React rysują elementy SVG, a CSS porusza gondolami, tłumem i reflektorami. Znak biletu, napisy sceniczne i pamiątkowe bilety powstały na potrzeby projektu. Paski na biletach są ozdobne. Nie zawierają kodu wejścia.

Inspirację dla palety, granatowego konturu i podróży przez miasto stanowiło [portfolio Keksika](https://keksik.keksik-4.chatgpt.site/). Nie przenosiliśmy ilustracji, nazw wydarzeń, logotypów, zdjęć ani kodu.

W [Liquid Glass UI](https://liquidglass.onemorethink.dev/) (MIT) rozważyliśmy Tabs, Action Button, Slide to Confirm, Dialog i Toast. Półprzezroczyste kontrolki korzystają z własnego CSS i natywnych elementów HTML, w tym dialogu. Bez kodu z tej biblioteki, WebGL ani dodatkowego renderera. Przy braku rozmycia kontrast pozostaje na jasnym tle. Pauza animacji i systemowe ograniczenie ruchu działają niezależnie od dźwięku.

| Składnik | Zakres | Licencja |
| --- | --- | --- |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | Nagłówki i litery na scenie, lokalne pliki przez Fontsource | SIL OFL 1.1 |
| [DM Sans](https://github.com/googlefonts/dm-fonts) | Etykiety i tekst, lokalne pliki przez Fontsource | SIL OFL 1.1 |
| [Lucide](https://lucide.dev/) | Ikony interfejsu z lucide-react | ISC oraz MIT dla ikon z Feather |
| [React](https://github.com/facebook/react) | React, React DOM, Scheduler | MIT |

Wersje zależności zapisano w [web/package-lock.json](../web/package-lock.json). Kopie informacji o prawach i licencjach dołączamy do aplikacji w [pliku NOTICE](../web/public/NOTICE.txt). Przy pracy lokalnej przeglądarka pobiera fonty i grafiki z tego samego serwera co interfejs.
