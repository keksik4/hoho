# sHoHop · obraz, dźwięk i źródła

**Prywatny, niekomercyjny pokaz · 12 grudnia 2026 r.** Przed publikacją lub użyciem komercyjnym trzeba osobno sprawdzić prawa do nagrań, zdjęć i znaków marek. Poniższe licencje dotyczą wskazanych składników.

## Ilustracje i modele zespołu

- **Znak i miasto.** [Tarcza ze wstążką](../web/public/safe-shohop.svg), [napis sHoHop z czapką](../web/src/Season.tsx), [panorama miasta](../web/src/art/AgentJourney.tsx), tramwaj i scena Summer Festival powstały w SVG i CSS. Postać reaguje na przebieg zadania i decyzję serwera. Animacje można zatrzymać w aplikacji lub ograniczyć w ustawieniach systemu.
- **Rodzina i choinka.** [Postacie i portrety](../web/src/FamilyFigure.tsx) rysujemy w SVG. Własną [choinkę](../web/public/family/pine.glb) przygotowaliśmy w Blenderze. [Światła](../web/src/family-tree.ts) animujemy w przeglądarce. Bez WebGL 2 widać [statyczną choinkę](../web/public/family/tree-poster.webp).
- **Słuchawki.** Geometrię [Sony WH-CH720N](../web/src/headphones/ch720.ts), [Sony WH-1000XM5](../web/src/headphones/xm5.ts) i [JBL Tune 720BT](../web/src/headphones/tune.ts) tworzymy w kodzie. To modele poglądowe. Podczas ładowania i bez WebGL 2 galeria pokazuje [lokalne obrazy](../web/public/headphones).
- **Karty i bilet.** Zespół narysował [bombkę ze słuchawkami i domek](../web/src/art/CardPrint.tsx), [kokardę](../web/src/WalletPanel.tsx) oraz [ozdobny odcinek biletu](../web/src/Verify.tsx). Paski na bilecie nie zawierają kodu wejścia. Trzy dni i 500 tys. odwiedzin to założenia fikcyjnego festiwalu.

## Kod, ikony i typografia

| Źródło | Wykorzystanie | Licencja |
| --- | --- | --- |
| [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) · Bilal Abdullah Gürşen | [`stepSpring`](../web/src/glass/spring.ts) porusza wskaźnik nawigacji. [Adaptacje w React i CSS](../web/src/glass/controls.tsx) obejmują [Tabs](https://liquidglass.onemorethink.dev/docs/tabs) i [Action Button](https://liquidglass.onemorethink.dev/docs/action-button). | MIT |
| [Three.js](https://github.com/mrdoob/three.js) | Wyświetlanie słuchawek i choinki w WebGL 2, wczytywanie modelu choinki przez GLTFLoader | MIT |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) i [DM Sans](https://github.com/googlefonts/dm-fonts) | Nagłówki oraz tekst interfejsu. Oba kroje ładowane lokalnie przez Fontsource. | SIL OFL 1.1 |
| [Lucide](https://lucide.dev/) · Lucide Icons and Contributors | Ikony interfejsu z `lucide-react`, w tym ikony z Feather autorstwa Cole’a Bemisa | ISC oraz MIT dla ikon z Feather |
| [React](https://github.com/facebook/react) · Meta Platforms i współtwórcy | React, React DOM i Scheduler | MIT |

[Pełne licencje i informacje o autorach](../web/public/NOTICE.txt) · [Wersje zależności](../web/package-lock.json) · [Rejestr komponentów Liquid Glass UI](https://liquidglass.onemorethink.dev/r/liquid-glass.json)

## Płatności, sklepy i fotografie

**Płatność testowa.** Lokalne znaki BLIK, Visa i Mastercard pochodzą z [Datatrans Payment Logos](https://github.com/datatrans/payment-logos/tree/b4175c79813792f1e2ab16c10cfd9f15d5af0e77/assets). Używamy plików SVG bez zmian na licencji [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ([kopia](../web/public/payment/LICENSE)). Znaki identyfikują opcje symulacji. Nie przyjmujemy płatności ani nie deklarujemy partnerstwa z markami.

**Karty podarunkowe.** [Znak Empiku](../web/public/payment/empik.svg) na karcie pochodzi z [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Empik.svg). Nazwę Media Expert wyświetlamy jako [tekst stylizowany w CSS](../web/src/Wallet.tsx). Prawa do oznaczeń pozostają przy właścicielach marek.

**Zdjęcia ofert** ładują się z zewnętrznych adresów podanych przy danym produkcie. [Podgląd oferty](../web/src/StorePreview.tsx) przedstawia dane katalogowe, datę odczytu i odnośnik do sklepu. Ruch kursora jest ilustracją. Zdjęcia i ikony sklepów nie mają w repozytorium odrębnej licencji na publikację.

[StoreMark](../web/src/StoreMark.tsx) zawiera 22 lokalne ikony sklepów i platform, w tym ikonę [aplikacji Media Expert wydawcy TERG SA](https://apps.apple.com/pl/app/media-expert/id6444892846). Dla ofert takich jak „MediaMarkt / Morele” ikona oznacza platformę. Przy linku do oferty komponent sprawdza również zgodność domeny. W zestawieniu źródeł korzysta z samych nazw. Jeśli brakuje ikony, nie można jej wczytać lub domena się nie zgadza, pojawia się monogram.

| Źródła ikon | Bezpośrednie odnośniki do plików |
| --- | --- |
| 4F, A | [4F](https://4f.com.pl/assets/icons/favicon-32x32.png) · [ABCfitness](https://www.abcfitness.pl/image/catalog/cart.png) · [Allegro](https://allegro.pl/favicon.ico) · [Alsen](https://www.alsen.pl/img/layout/template_alsen/alsen_favicon.png) |
| C, D, E | [Czytio.pl](https://czytio.pl/img/xfavicon-32x32.png.pagespeed.ic.M5edpV0p0R.png) · [Decathlon](https://www.decathlon.pl/favicon.ico) · [Empik](https://www.empik.com/b/mp/img/favicons/favicon-32x32.png) · [ERLI](https://cdn.prod.erli.tech/favicons/erli/favicon.ico) |
| I, J, K, L | [IKEA](https://www.ikea.com/global/assets/dwf/nav/favicon.ico) · [JBL](https://pl.jbl.com/on/demandware.static/Sites-JB-PL-Site/-/default/dw3d5a9e6f/favicon-32x32.png) · [Kaufland](https://firma.kaufland.pl/bundles/assets/themes/kaufland/favicon/favicon-32x32.png) · [Komputronik](https://front.komputronik.pl/front-static/favicon/favicon-32x32.png) · [Loombard](https://www.loombard.pl/favicon.ico) |
| M, R | [Media Expert](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/90/4e/f3/904ef3c8-d568-b29e-2223-2a0d411916f6/AppIcon-0-0-1x_U007ephone-0-1-85-220.png/60x60bb.jpg) · [MediaMarkt](https://mediamarkt.pl/assets/manifest/favicon-Media-48x48.png) · [refurbed](https://www.refurbed.pl/assets/favicons/favicon-32x32.png) · [RTV EURO AGD](https://www.euro.com.pl/static-assets/favicon.b4d3.ico) |
| S, T, Z | [Skisport](https://aktivcdn.dk/static/img/favicon/skisportfr.png?v=20261211111321) · [Sony Centre](https://scentre.pl/gfx/favicon.ico) · [Sportano](https://sportano.pl/static/version48477307824/frontend/Strix/SCommerceOne/pl_PL/Magento_Theme/apple-touch-icon-120x120.png) · [Thule](https://www.thule.com/favicon.ico?v=4) · [zooplus](https://www.zooplus.pl/favicon.ico) |

## Dwie rozmowy o bilecie

Scenariusze i napisy przygotował zespół. W [ElevenLabs](https://elevenlabs.io/text-to-speech) użyliśmy modelu Eleven v4 i głosów syntetycznych „Emily - Natural & Likable” oraz „Jonas - Deep, Clear”. [Informacja o nagraniach](../web/public/dialogue/NOTICE.txt) wskazuje wyłącznie niekomercyjny pokaz z oznaczeniem ElevenLabs. Przed użyciem komercyjnym należy zastąpić nagrania.

[Odtwarzacz](../web/src/Player.tsx) korzysta z przygotowanych wcześniej plików MP3. Nie używa mikrofonu ani nie nawiązuje połączenia telefonicznego.

- **Pokaz Alt+3.** Asystent sHoHop rozmawia ze sprzedawcą Leo. [Siedem kwestii po polsku](../web/public/dialogue/pl/manifest.json) ma [polskie i angielskie napisy](../web/src/polishDialogue.ts). Angielskie tłumaczenie pojawia się w angielskiej wersji interfejsu. [Scenariusz pokazu](../web/src/showScript.ts) obejmuje sprawdzenie i odrzucenie oferty Leo oraz włączenie obserwacji biletu w symulacji.
- **Ręczna weryfikacja biletu SF-204.** Przy niezmienionej treści podejrzanej oferty można odsłuchać rozmowę fanki z przewodnikiem po niemiecku. [Czterem nagraniom odpowiada dziewięć fragmentów napisów](../web/public/dialogue/manifest.json). Tłumaczenie jest polskie lub angielskie, zgodnie z językiem interfejsu.

## Inspiracje

[Portfolio Keksika](https://keksik.keksik-4.chatgpt.site/) zainspirowało wyrazisty kontur i podróż przez miasto. Układ sceny nawiązuje do [Poland.gg](https://poland.gg/) i [NoiceSS](https://noicess.fun/), ruch przycisków do [Bencho](https://bencho.dev/), a podpowiedzi przy ikonach do [basecn](https://basecn.dev/docs/components/tooltip).

Przy wyborze typografii i układów porównywaliśmy [Refero](https://refero.design/), [DesignMD Supply](https://www.designmd.supply/), [Design.md Store](https://designmd-store.com/), [CollectUI](https://collectui.com/), [Designeer](https://designeer.xyz/components), [Inspora](https://www.inspora.design/), [what_da_hack](https://whatdahack.pl/) i [ObsidianUI](https://www.obsidianui.dev/). Z tych galerii nie przenosiliśmy kodu, grafik ani plików DESIGN.md.

### Product marks

The sHoHop wordmark and by MM signature are local artwork. The homepage links to [e2e](https://e2e.com/) with its original [terminal wordmark](https://e2e.com/_next/static/immutable/media/e2e-logotype-terminal.1o-ub_niwwvx1.svg), rendered in its native aspect ratio. The smaller e2e symbol is the official [e2e website icon](https://e2e.com/_next/static/immutable/media/favicon-light.2-q6f0nssinhj.svg). The [Anthropic](https://github.com/simple-icons/simple-icons/blob/develop/icons/anthropic.svg) and [Claude](https://github.com/simple-icons/simple-icons/blob/develop/icons/claude.svg) paths come from [Simple Icons](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md) under CC0. The marks identify the language model and test tooling. They belong to their respective owners.
