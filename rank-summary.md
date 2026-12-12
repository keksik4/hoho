# Ranking ofert w wersji 7b10c10

12 grudnia 2026 r. Sprawdzenie lokalnego katalogu z commita `7b10c10a24e9cf69006f0540498293a43b338f91`. Test wywołuje funkcję `search` z nowym `PriceBook`, bez modelu, przeglądarki i odświeżania sklepów.

## 150 wyszukiwań

Sprawdzono telefony, słuchawki, głośniki, plecaki, telewizory, tostery, rolki, buty, rowery i biurka. Każdy produkt z limitem 200, 1000 i 2000 zł wystąpił w pięciu wariantach. Były to zwykłe zapytanie i prośba o najtańszy produkt, każde bez profilu oraz z profilem dorosłego z zainteresowaniem, a także zwykłe zapytanie z profilem bez zainteresowań.

- 135 wyników. Pierwsza pozycja mieściła się w limicie symulacji we wszystkich 135 przypadkach. W 100 znano koszt dostawy. W 35 limit obejmował tylko produkt.
- 15 pustych wyników dla telefonu, telewizora i roweru do 200 zł. W 54 z 54 niepustych wyszukiwań najtańszej opcji pierwsza cena była najniższa na zwróconej liście.
- 90 pierwszych pozycji miało ocenę co najmniej 4/5. W 45 brakowało oceny. Liczby dotyczą wyszukiwań, więc ten sam model może wystąpić wielokrotnie.

## Granice i ryzyka

Przeszło 77 testów jednostkowych z 11 plików oraz 6 prób granicznych. Przy limicie 200 zł model za 190 zł z oceną 4,8 ze 100 opinii wyprzedził zarówno 4,5 ze 100 opinii, jak i pojedynczą 5 za 200 zł. Cena 200,01 zł wypadła poza limit. Ocena 3,99 przegrała z 4,00. Przy górnej cenie 200 zł wariant za 160 zł konkurował w tym samym przedziale, a za 159,99 zł już w niższym.

Dodatkowa próba z profilem dziecka wykazała, że ranking może przesunąć model dla dorosłych przed wariant dziecięcy. Dla roweru do 2000 zł pierwszy był Kross XPRT 9.2 M18. Dopasowanie wieku pozostaje preferencją. Brak oceny nie potwierdza jakości, a brak kosztu wysyłki nie oznacza bezpłatnej dostawy.
