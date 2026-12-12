# Product prices and delivery costs

The [catalog snapshot](../api/data) dated **12 December 2026** covers 488 product variants and 533 offers from 25 domains.
Each variant has a unique `id`. Each offer records the product page (`url`), the observation date (`checkedAt`) and the item price (`priceGrosz`).
Divide `priceGrosz` by 100 to get the price in Polish złoty (PLN). The snapshot contains 532 offers dated 12 December and one dated 9 December.

Customer accounts, gift cards, sHoHop discounts and orders are simulated. Product pages can change after the recorded date.

## Example product pages

The counts below cover selected categories. The delivery column counts offers with a known shipping charge, including free delivery.

| Category | Variants | Offers | Known delivery cost | Examples |
| --- | ---: | ---: | ---: | --- |
| Smartphones | 30 | 32 | 32 | Samsung Galaxy S25 12/128 GB at [MediaMarkt](https://mediamarkt.pl/pl/product/_smartfon-samsung-galaxy-s25-5g-12-gb128-gb-czarny-1497165.html) and [Media Expert](https://www.mediaexpert.pl/smartfony-i-zegarki/smartfony/smartfon-samsung-galaxy-s25-5g-12-128gb-6-2-120hz-czarny-sm-s931), [realme 16 Pro+ at Komputronik](https://www.komputronik.pl/product/1000570/realme-16-pro-5g-12-512gb-master-gold.html) |
| TVs | 30 | 34 | 26 | Hisense 43A6S at [MediaMarkt](https://mediamarkt.pl/pl/product/_telewizor-led-hisense-43a6s-43-4k-ai-4k-upscaler-ai-smooth-motion-czarny-1504462.html) and [Media Expert](https://www.mediaexpert.pl/telewizory-i-rtv/telewizory/telewizor-hisense-43a6s-43-4k-vidaa-dolby-vision-hdmi-2-1) |
| Inline skates | 30 | 30 | 30 | [K2 F.I.T 90 BOA at Skisport](https://skisport.pl/k2-fit-90-boa-yworolki-mskie-czarny-24478), [Hi-Tec Rizzo at ABCfitness](https://www.abcfitness.pl/sport-i-rekreacja-c48/skating-c128/rolki-i-wrotki-c51/lyzworolki-meskie-hi-tec-rizzo-p29322) |
| Toasters | 30 | 33 | 30 | Philips HD2581/00 at [Komputronik](https://www.komputronik.pl/product/368959/philips-hd2581-00.html) and [Morele on MediaMarkt](https://mediamarkt.pl/pl/product/_tostery-philips-daily-collection-hd258100-bialy-156390784.html) |
| Backpacks | 45 | 46 | 3 | Decathlon’s [Arpenaz 50](https://www.decathlon.pl/p/plecak-turystyczny-quechua-arpenaz-50-10-litrow/301684/c43m8502149) and [Escape 500 Rolltop](https://www.decathlon.pl/p/plecak-turystyczny-quechua-escape-500-rolltop-23-litry/334561/c328m8971405) |
| Desks | 33 | 33 | 0 | IKEA MICKE [105 × 50 cm](https://www.ikea.com/pl/pl/p/micke-biurko-bialy-80213074/) and [142 × 50 cm](https://www.ikea.com/pl/pl/p/micke-biurko-bialy-90214308/) are separate variants. |

## Comparing sources

The catalog contains 31 distinct `store` labels. A label can identify a retailer, a marketplace or a marketplace seller.
For example, MediaMarkt and Morele on MediaMarkt share a domain. Only the product page counts toward the domain total. Image hosts are excluded.

Of the 488 variants, 32 have offers from at least two domains and 456 have offers from one domain each.
Different domains can share an owner or reuse the same reviews. Compare the full model number, colour, condition and seller on each listing.

## How prices are calculated

When online price checks are enabled, [search](../api/search.ts) can select up to six offers for new products near the top of the results.
The [price checker](../api/public-prices.ts) accepts a PLN price from a matching product page that shows the item in stock.
It excludes members-only prices. If it cannot confirm the price, the app keeps the previous dated observation.
Refreshing a price leaves shipping costs, ratings and size availability unchanged.

The simulation subtracts any [sHoHop discount](../api/coupons.ts) from the item price and adds known delivery costs.
For example, Media Expert listed the Hisense 43A6S at 1,299.99 zł with free shipping.
The [KINO50 rule](../shared/coupons.ts) applies a 5% discount capped at 50 zł, giving a simulated total of **1,249.99 zł**.
This code is specific to sHoHop. The retailer has not confirmed it.

## Reading delivery costs

The snapshot includes shipping costs for 321 of 533 offers. A value of `shippingGrosz: 0` means the recorded delivery option was free.
When the field is absent, the checkout displays **Check delivery cost** and the simulation covers the item price only.
Free collection and rates advertised as “from” do not establish the cost of delivery.

- **Inline skates.** The recorded rates use [prepaid DPD shipping at Sportano](https://sportano.pl/dostawa), [DPD home delivery at Skisport](https://skisport.pl/dostawa) or the prepaid rate on the ABCfitness product page.
- **Backpacks.** Both Decathlon examples above use the [InPost parcel locker rate](https://www.decathlon.pl/lp/i/dostawa) of 9.99 zł. Check with the retailer that the option is available for your order.
- **Desks and TVs.** The snapshot has no exact delivery quote for [IKEA desks](https://www.ikea.com/pl/pl/customer-service/services/delivery/) or [TVs from Komputronik](https://www.komputronik.pl/informacje/pomoc/dostawa/).

Confirm the delivery date with the retailer for every offer.
