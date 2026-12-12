# Skąd pochodzą ceny

Stan katalogu z 12 grudnia 2026 r. W [plikach ofert](../api/data/) każda pozycja ma identyfikator wariantu, a każda oferta ma własny odnośnik `url`, datę odczytu `checkedAt` i cenę detaliczną w groszach `priceGrosz`. Dane klientów, karty podarunkowe, kody sHoHop i zamówienia są symulowane.

## Przykłady do sprawdzenia

| Kategoria | Warianty | Oferty | Ze znanym kosztem wysyłki | Karty sklepów |
| --- | ---: | ---: | ---: | --- |
| Smartfony | 30 | 32 | 32 | Galaxy S25 12/128 GB w [MediaMarkt](https://mediamarkt.pl/pl/product/_smartfon-samsung-galaxy-s25-5g-12-gb128-gb-czarny-1497165.html) i [Media Expert](https://www.mediaexpert.pl/smartfony-i-zegarki/smartfony/smartfon-samsung-galaxy-s25-5g-12-128gb-6-2-120hz-czarny-sm-s931), [realme 16 Pro+ w Komputroniku](https://www.komputronik.pl/product/1000570/realme-16-pro-5g-12-512gb-master-gold.html) |
| Telewizory | 30 | 34 | 26 | Hisense 43A6S w [MediaMarkt](https://mediamarkt.pl/pl/product/_telewizor-led-hisense-43a6s-43-4k-ai-4k-upscaler-ai-smooth-motion-czarny-1504462.html) i [Media Expert](https://www.mediaexpert.pl/telewizory-i-rtv/telewizory/telewizor-hisense-43a6s-43-4k-vidaa-dolby-vision-hdmi-2-1) |
| Rolki | 30 | 30 | 30 | [K2 F.I.T 90 BOA](https://skisport.pl/k2-fit-90-boa-yworolki-mskie-czarny-24478), [Hi-Tec Rizzo](https://www.abcfitness.pl/sport-i-rekreacja-c48/skating-c128/rolki-i-wrotki-c51/lyzworolki-meskie-hi-tec-rizzo-p29322) |
| Tostery | 30 | 33 | 30 | Philips HD2581/00 w [Komputroniku](https://www.komputronik.pl/product/368959/philips-hd2581-00.html) i [Morele na MediaMarkt](https://mediamarkt.pl/pl/product/_tostery-philips-daily-collection-hd258100-bialy-156390784.html) |
| Plecaki | 45 | 46 | 3 | Decathlon [Arpenaz 50](https://www.decathlon.pl/p/plecak-turystyczny-quechua-arpenaz-50-10-litrow/301684/c43m8502149) i [Escape 500 Rolltop](https://www.decathlon.pl/p/plecak-turystyczny-quechua-escape-500-rolltop-23-litry/334561/c328m8971405) |
| Biurka | 33 | 33 | 0 | IKEA MICKE [105 × 50 cm](https://www.ikea.com/pl/pl/p/micke-biurko-bialy-80213074/) i [142 × 50 cm](https://www.ikea.com/pl/pl/p/micke-biurko-bialy-90214308/) to osobne warianty |

## Ile źródeł potwierdza wynik

Cały zapisany katalog obejmuje 488 pozycji i 533 oferty na 25 domenach. Pole `store` ma 31 różnych wartości. Oznacza sklep, platformę lub platformę z nazwą partnera. Przykładowo MediaMarkt i Morele na MediaMarkt korzystają z jednej domeny. Adresy zdjęć nie zwiększają liczby źródeł.

Dla 32 pozycji są oferty z co najmniej dwóch różnych domen. Pozostałe 456 ma po jednym źródle. Różne domeny nie gwarantują odrębnych właścicieli ani niezależnego pochodzenia opinii. Przy porównaniu sprawdź pełny kod modelu, kolor, stan i sprzedawcę na karcie.

## Jak odczytać kwotę

[Serwer](../api/public-prices.ts) może sprawdzić do sześciu ofert nowych produktów na początku listy. Przyjmuje cenę w PLN z pasującej karty dostępnego produktu. Odrzuca ceny wymagające członkostwa. Gdy nie potwierdzi kwoty, pozostaje ostatni odczyt z datą. Odświeżenie ceny nie aktualizuje kosztu wysyłki, ocen ani dostępności rozmiarów.

W symulacji od ceny produktu odejmujemy [rabat sHoHop](../api/coupons.ts) i doliczamy znaną wysyłkę. Przykładowo Hisense 43A6S w Media Expert kosztował 1299,99 zł. Kod KINO50 daje w sHoHop 1249,99 zł. Sklep nie potwierdza tego kodu.

`shippingGrosz: 0` oznacza potwierdzoną darmową wysyłkę. Bez tego pola użytkownik widzi „Dostawa do sprawdzenia”, a kwota obejmuje sam produkt. Bezpłatny odbiór i stawki „od” nie wystarczają do wyliczenia kosztu.

- Dla rolek uwzględniamy [DPD przy przedpłacie w Sportano](https://sportano.pl/dostawa), [DPD do domu w Skisport](https://skisport.pl/dostawa) lub stawkę przedpłaty z karty ABCfitness.
- Dla dwóch pokazanych plecaków przyjęliśmy [Paczkomat InPost w Decathlonie](https://www.decathlon.pl/lp/i/dostawa) za 9,99 zł. Dostępność tej metody trzeba potwierdzić w sklepie.
- W przypadku biurek [IKEA](https://www.ikea.com/pl/pl/customer-service/services/delivery/) i telewizorów [Komputronika](https://www.komputronik.pl/informacje/pomoc/dostawa/) nie mamy dokładnej wyceny dostawy. Termin doręczenia każdej oferty wymaga sprawdzenia.
