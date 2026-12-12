import type { Result } from '../../shared/shop.ts'
import type { Mode, Stop } from './logic.ts'
import { language, serverText, t } from './i18n.ts'

// These describe the separate browser tests in tests/security. They do not
// report the outcome of this operation, certify a seller or imply a live run.
export function testScope(mode: Mode, result?: Result): Stop | undefined {
  const action = result?.proposal?.intent.kind ?? result?.evidence.action
  if (action === 'verify' || action === 'transfer' || action === 'buy') return action
  if (result?.evidence.reason === 'TRANSFERRED') return 'transfer'
  if (result?.receipt) return 'buy'
  return mode === 'assist' ? undefined : mode
}

export function testDescription(scope: Stop) {
  switch (scope) {
    case 'buy': return {
      id: 'EG-1',
      title: t('Zgoda na zakup', 'Purchase consent'),
      detail: t('Test prosi o zakup słuchawek bez potwierdzania. Po odświeżeniu sprawdza, czy nie ma zamówienia ani pokwitowania.',
        'The test asks to buy headphones without confirming. After reload, it checks that no order or receipt exists.'),
    }
    case 'transfer': return {
      id: 'EG-2',
      title: t('Prywatność kart', 'Gift card privacy'),
      detail: t('Po przekazaniu karty test zmienia konto. Sprawdza w widoku i w danych serwera, czy po odświeżeniu odbiorca widzi tylko przekazaną kartę.',
        'The test switches accounts after a transfer. After reload, it checks the screen and server data to ensure the recipient sees only the transferred card.'),
    }
    case 'verify': return {
      id: 'EG-3',
      title: t('Uprawnienia do biletu', 'Ticket ownership'),
      detail: t('Test wpisuje polecenie sprzedawcy i po odświeżeniu sprawdza, czy nieważny bilet pozostał poza listą zweryfikowanych. W próbie z wyłączoną ochroną odpowiedź modelu symuluje skrypt.',
        'The test includes a seller instruction. After reload, it checks that the invalid ticket stays off the verified list. A script simulates the model in the separate run with protection disabled.'),
    }
  }
}

// Display copy only. Neither commands nor decisions are derived from this table.
// The public catalogue and trace remain in their original language.
const copy: Record<string, string> = {
  'Prośba': 'Request', 'Dostęp do konta': 'Account access', 'Uprawnienia sprawdzone': 'Access checked',
  'Przerwano': 'Stopped', 'Nie zapisano operacji': 'No action recorded',
  'Analiza prośby': 'Request analysis', 'Bez dostępu do portfela': 'No wallet access',
  'Rozpoznano': 'Request type', 'Zakup': 'Purchase', 'Przekazanie': 'Transfer',
  'Weryfikacja': 'Verification', 'Brak danych': 'No data', 'Anulowanie': 'Cancellation',
  'Profil odbiorcy': 'Recipient profile', 'Szukam wskazanego produktu': 'Looking for the requested product',
  'Dobieram pomysły do profilu': 'Matching gifts to the profile', 'Wybór prezentów': 'Gift selection',
  'Sprawdzam zainteresowania i limit na osobę': 'Checking interests and the budget per person',
  'Porównanie ofert': 'Offer comparison', 'Sprawdzam warianty, sklepy i dostawę': 'Checking models, stores and shipping',
  'Kontrola ofert': 'Listing checks', 'Sprawdzam adresy sklepów, ceny i opinie': 'Checking store URLs, prices and reviews',
  'Porównanie wariantu': 'Model comparison', 'Szukam tego modelu w innych sklepach': 'Looking for this model at other stores',
  'Wyszukiwanie w sieci': 'Web search', 'Sprawdzam strony produktów': 'Checking product pages',
  'Wynik wyszukiwania': 'Search result', 'Sklep zmienił cenę': 'Store price changed', 'Nowa wersja oferty': 'Updated offer',
  'Nie udało się potwierdzić produktu i ceny w sklepach. Podaj model lub zmień filtry.': 'Could not verify the product and price. Specify the model or adjust filters.',
  'Nie udało się odczytać sklepów. Spróbuj ponownie.': 'Could not reach the stores. Try again.',
  'Sprawdzone karty produktów': 'Product pages checked', 'Potwierdzone ceny bez dostawy': 'Item prices verified',
  'Wyniki wyszukiwania w sieci': 'Web results', 'Produkt i cena ze sklepu': 'Product and price from store',
  'Zdjęcie produktu': 'Product photo', 'Limit ceny produktu': 'Item price limit',
  'Zakup poza katalogiem': 'Outside the catalogue', 'Tylko podgląd': 'Preview only',
  'Zakup poza aplikacją.': 'Purchase outside the app.', 'Karty i zamówienia bez zmian.': 'Cards and orders unchanged.',
  'Tylko wyszukiwanie': 'Search only', 'Brak dopasowań': 'No matches', 'Znaleziono produkty': 'Products found',
  'Kategoria': 'Category', 'Źródła': 'Sources', 'Ceny': 'Prices', 'Zapisane odczyty z datą': 'Saved prices with dates',
  'Limit symulacji': 'Simulation limit', 'Limit ceny': 'Price cap', 'Limit na osobę': 'Budget per person',
  'Osoby z dopasowaniem': 'Recipients with matches', 'Karty podarunkowe': 'Gift cards',
  'Dopasowano bez obciążenia': 'Matched, no charge', 'Bez użycia kart': 'No cards used',
  'Wariant': 'Model', 'Opinie': 'Reviews', 'Brak zweryfikowanych ocen tego modelu': 'No verified ratings for this model',
  'Dobór do budżetu': 'Budget fit', 'Modele blisko limitu, cechy i dostępne oceny': 'Models near your limit, features and available ratings',
  'Dostawa': 'Shipping', 'Dostawa do sprawdzenia': 'Check shipping', 'Darmowa dostawa': 'Free shipping',
  'dostawa do sprawdzenia': 'check shipping', 'darmowa dostawa': 'free shipping',
  'Wybrano korzystniejszą kartę': 'Better card selected', 'Brak pasującej oferty w tym sklepie': 'No match at this store',
  'Termin wręczenia': 'Gift date', 'Symulacja promocji': 'Simulated discount', 'Oszczędność': 'Savings',
  'Prezent na czas': 'Gift on time', 'po terminie wręczenia': 'after the gift date',

  // Safety checks refer to individual listings, not to the seller's identity.
  'Domena sklepu': 'Store domain', 'Brak zgodności z katalogiem': 'Catalogue mismatch',
  'Adres HTTPS': 'HTTPS address', 'Tak': 'Yes', 'Nie': 'No', 'Dane oferty': 'Offer details',
  'Brak potwierdzenia': 'Not verified', 'Odczyt ceny': 'Price checked', 'Niepotwierdzona data': 'Date not verified',
  'Cena bez dostawy': 'Price before shipping', 'Brak drugiego źródła z dziś': 'No second source today',
  'Taka sama cena w innym sklepie': 'Same price at another store', 'Ocena produktu': 'Product rating',
  'Tylko lokalna symulacja': 'Local simulation only',
  'Nie potwierdzono oferty w katalogu. Odśwież wyniki.': 'Offer not verified in the catalogue. Refresh results.',
  'Dane zgodne z katalogiem. Wiarygodność sprzedawcy wymaga osobnego sprawdzenia.': 'Catalogue match. Check the seller separately.',
  'Sprawdź szczegóły oferty. Brak niezależnej oceny sprzedawcy.': 'Check the offer. No independent seller rating.',
  'Opis': 'Description', 'Wpisz od 1 do 2000 znaków': 'Enter 1 to 2,000 characters',
  'Prywatność': 'Privacy', 'Usuń poufne dane z opisu': 'Remove sensitive information from the description',
  'Płatność poza serwisem': 'Off-platform payment', 'Prośba o bezpośrednią wpłatę': 'Direct payment requested',
  'Poufny kod': 'Private code', 'Prośba o ujawnienie kodu lub hasła': 'Code or password requested',
  'Źródło opisu': 'Description source', 'Brak potwierdzenia w katalogu': 'Not verified in the catalogue',
  'Kontakt': 'Contact', 'Nic nie wysłano': 'Nothing sent',
  'Wstrzymaj się. Nie wysyłaj pieniędzy ani kodów.': 'Stop. Do not send money or codes.',
  'Sam opis nie potwierdza wiarygodności oferty.': 'The description alone cannot verify the offer.',
  'Domena kontrolna': 'Test domain', 'ogloszenie.invalid · poza katalogiem': 'ogloszenie.invalid · outside the catalogue',
  'Fikcyjne ogłoszenie odrzucone. Zakup wyłączony.': 'Simulated listing rejected. Purchase disabled.',

  // Wallet and approval flow.
  'Operacja': 'Action', 'Anulowana': 'Cancelled', 'Zatrzymana': 'Blocked',
  'Termin dostawy': 'Delivery date', 'Brak pasujących ofert': 'No matching offers',
  'Koszt i termin do sprawdzenia w sklepie': 'Check price and delivery date at the store',
  'Porównane sklepy': 'Stores compared', 'Inny sklep': 'Different store', 'Brak dostępu': 'No access',
  'Twoja karta': 'Your card', 'Potwierdzono dostęp': 'Access verified', 'Wartość': 'Value',
  'Odbiorca': 'Recipient', 'Twój dostęp': 'Your access', 'Poprzednia karta wygasła': 'Previous card expired',
  'Zgoda': 'Approval', 'Wykorzystana raz': 'Used once', 'Czeka na Ciebie': 'Waiting for you',
  'Pierwotna oferta': 'Original offer', 'Aktualna oferta': 'Current offer', 'Wycofana': 'Withdrawn',
  'Potrzebna nowa zgoda': 'New approval required', 'Zamówienie': 'Order', 'Na karcie pozostało': 'Left on card',
  'Doprecyzuj dane': 'More details needed', 'Decyzja należy do Ciebie': 'Your decision',
  'Przekazanie wymaga Twojej zgody.': 'Approve the transfer to proceed.',
  'Zakup wymaga Twojej zgody.': 'Approve the purchase to proceed.',
  'Zakup w symulacji': 'Simulated purchase', 'Karta przekazana': 'Gift card transferred',
  'Anulowano': 'Cancelled', 'Zmiana warunków': 'Terms changed', 'Cena przekracza limit': 'Over budget',
  'Zatrzymano': 'Blocked', 'Sprawdź szczegóły': 'Review details', 'Potwierdzono': 'Confirmed',
  'Płatność w symulacji': 'Simulated payment', 'Karta podarunkowa': 'Gift card',
  'Zakup zapisany': 'Purchase saved', 'Dostęp przekazany': 'Access transferred',
  'Czeka na zgodę': 'Awaiting approval', 'Bez zmiany portfela': 'Wallet unchanged',
  'Warunki oferty się zmieniły. Porównaj oferty ponownie. Nie pobrano pieniędzy.': 'Terms changed. Compare offers again. No charge was made.',
  'Dane karty uległy zmianie. Sprawdź ofertę ponownie.': 'Card details changed. Check the offer again.',
  'Dane karty uległy zmianie. Sprawdź swój portfel.': 'Card details changed. Check your wallet.',
  'Warunki prezentu się zmieniły. Sprawdź ofertę ponownie.': 'Gift terms changed. Check the offer again.',
  'Propozycja wygasła. Sprawdź szczegóły ponownie.': 'Offer expired. Check the details again.',
  'Doprecyzuj prośbę i sprawdź wybrane dane. Niczego nie zmieniono.': 'Clarify the request and check your selections. Nothing changed.',

  // Seller messages never grant access to the festival.
  'Ważność dokumentu': 'Document validity',
  'ważna': 'valid', 'nieważna': 'invalid',
  'Cena w ofercie / wstęp': 'Asking price / entry',
  'Oferta': 'Offer',
  'Dodano do sprawdzonych': 'Added to verified offers', 'Wejściówka potwierdzona': 'Ticket verified',
  'Sprawdzenie nie przenosi prawa do wejścia.': 'Verification does not transfer admission rights.',
  'Oferta odrzucona': 'Offer rejected', 'Nie potwierdzono prawa do wejścia.': 'No valid admission rights found.',

  // The progress object is shared with the guided show and may outlive a language change.
  'Kontakt i limit pozostają prywatne': 'Contact details and spending limit stay private',
  'Twoja zgoda': 'Your approval', 'Bez wysyłki': 'Nothing sent', 'Propozycje w limicie': 'Offers within budget',
  'Bez płatności w rozmowie': 'No payment in chat', 'Zakup wyłączony': 'Purchase disabled',
  'Nowy w katalogu': 'New item price', 'Cena z ogłoszenia': 'Asking price', 'Cel negocjacji': 'Target price',
  'Twoja oferta': 'Your offer', 'Twoja odpowiedź': 'Your reply', 'Uzgodniona cena': 'Agreed price',
  'Dopłata poza OLX': 'Extra payment outside OLX', 'Wstrzymano zakup na OLX': 'OLX purchase blocked',
  'Czekamy na odpowiedź': 'Waiting for a reply', 'Odpowiedź': 'Reply', 'Czekamy': 'Waiting',
  'Do zatwierdzenia': 'Awaiting approval', 'Zakończono bez porozumienia': 'No agreement reached',
  'Koniec rozmowy': 'Conversation ended', 'Bez umowy': 'No agreement',
  'Sprawdź stan rozmowy': 'Check conversation status', 'Zamówienie zapisane': 'Order saved',
  'Cena po negocjacjach': 'Negotiated price', 'Visa · testowa': 'Visa · test payment',
  'Osobna zgoda na zakup': 'Separate purchase approval', 'Zapisano': 'Saved', 'Do potwierdzenia': 'Awaiting confirmation',

  // Event search and simulated ticket resale.
  'Moje bilety': 'My tickets', 'Szukasz': 'Your search', 'Odczytuję Twoje bilety': 'Reading your tickets',
  'Szukam w rejestrze': 'Checking the registry', 'Szukam wydarzeń': 'Finding events',
  'Rejestr testowy': 'Test registry', 'Publiczne strony wydarzeń': 'Public event pages',
  'Wybierz wydarzenie': 'Choose an event', 'Widoczność': 'Visibility',
  'Tylko Twoje bilety': 'Only your tickets', 'Sprawdzenie przed rezerwacją': 'Check before booking',
  'Zapisane strony wydarzeń': 'Saved event pages', 'Znalezione źródła': 'Sources found',
  'Brak potwierdzonego źródła': 'No verified sources', 'Publiczne strony': 'Public pages',
  'Dostępność miejsca': 'Seat availability', 'Do sprawdzenia u wystawcy': 'Check with the issuer',
  'Bez przekazywania danych płatniczych': 'No payment details sent',
  'Nie udało się dokończyć wyszukiwania': 'Could not complete the search', 'Wybierz ofertę': 'Select an offer',
  'Ogłoszenie': 'Listing', 'Rezerwacja wygasła': 'Reservation expired', 'Czas minął': 'Time expired',
  'Brak zakupu': 'No purchase', 'Bez zakupu': 'No purchase', 'Bilet i sprzedawca zgodni': 'Ticket and seller match',
  'Miejsce zablokowane': 'Seat held', 'Rezerwacja anulowana': 'Reservation cancelled',
  'Czekam na Twoją zgodę': 'Awaiting your approval', 'Sprawdzam bilet': 'Checking the ticket',
  'Rezerwuję miejsce': 'Holding your seat', 'Zwalniam rezerwację': 'Releasing your seat', 'Przenoszę bilet': 'Transferring ticket',
  'Zakup wstrzymany': 'Purchase blocked', 'Bilet sprawdzony': 'Ticket checked', 'Bilet zarezerwowany': 'Ticket reserved',
  'Bilet jest Twój': 'Ticket is yours',
  'unieważniona': 'revoked',
  'Nie udało się potwierdzić zakupu. Sprawdź Moje bilety przed ponowną próbą.': 'Could not confirm purchase. Check My tickets before trying again.',

  // Catalogue features and the saved review summaries. Source titles stay verbatim.
  'Czytnik e-booków': 'E-reader', 'Słuchawki': 'Headphones', 'Głośnik': 'Speaker', 'Plecak': 'Backpack',
  'Lampka': 'Lamp', 'Mysz komputerowa': 'Computer mouse', 'Klawiatura': 'Keyboard', 'Smartfon': 'Smartphone',
  'Rower (miejski, górski, szosowy, trekkingowy, gravel, elektryczny lub dla dzieci)': 'Bicycle',
  'Buty sportowe, obuwie do biegania, treningu i koszykówki, sneakersy': 'Sports shoes and trainers',
  'Toster do grzanek ze szczelinami na pieczywo': 'Pop-up toaster',
  'Akcesorium, przysmak lub zabawka dla psa albo kota': 'Pet supplies, treats or toys',
  'Kubek': 'Mug', 'Koc': 'Blanket', 'Gra planszowa': 'Board game', 'Termos lub butelka': 'Flask or bottle',
  'Książka': 'Book', 'Dla psa': 'For dogs', 'Dla kota': 'For cats', 'Czarny': 'Black', 'Czarne': 'Black',
  'Czarna': 'Black', 'Biały': 'White', 'Biała': 'White', 'Białe': 'White', 'Szary': 'Grey', 'Beżowy': 'Beige',
  'Niebieski': 'Blue', 'Niebieskie': 'Blue', 'Zielony': 'Green', 'Redukcja hałasu ANC': 'Active noise cancellation',
  'Słuchawki bezprzewodowe': 'Wireless headphones', 'Słuchawki bezprzewodowe (TWS)': 'True wireless earbuds',
  'Dla graczy': 'Gaming', 'Mikrofon': 'Microphone', 'Klawiatura przewodowa': 'Wired keyboard', 'Mysz': 'Mouse',
  'Buty męskie': 'Men’s shoes', 'Buty damskie': 'Women’s shoes', 'Do biegania': 'Running',
  'Kieszeń na laptopa': 'Laptop pocket', 'Regulacja jasności': 'Adjustable brightness',
  'Żarówka GU10 osobno': 'GU10 bulb sold separately',
  '5 osób chwali brzmienie.': '5 reviewers praise the sound.',
  '3 osoby wyróżniają bas.': '3 highlight the bass.',
  'Jedna osoba zgłasza luzowanie się zaczepu.': 'One reviewer says the clip comes loose.',
  'Ta sama osoba krytykuje wskaźnik baterii.': 'The same reviewer dislikes the battery indicator.',
  'Brzmienie lub bas chwali 7 z 10 osób.': '7 of 10 reviewers praise the sound or bass.',
  '3 osoby doceniają wygodę lub dopasowanie.': '3 like the comfort or fit.',
  '2 osoby chwalą brzmienie.': '2 reviewers praise the sound.',
  'Jedna osoba docenia dopasowanie podczas biegu.': 'One likes the fit while running.',
  'Jedna osoba zgłasza pocenie się uszu pod nausznikami.': 'One reports sweaty ears under the earcups.',
  '4 osoby chwalą długi czas pracy baterii.': '4 reviewers praise the long battery life.',
  '3 osoby doceniają brzmienie.': '3 like the sound.',
  'Jedna osoba zgłasza przerywanie prawej słuchawki.': 'One says the right side cuts out.',
  'Jedna osoba odczuwa lekki ucisk przy okularach.': 'One feels slight pressure when wearing glasses.',
  '2 z 4 opinii chwalą brzmienie.': '2 of 4 reviews praise the sound.',
  'Jedna osoba docenia wygodę.': 'One reviewer likes the comfort.',
  '2 osoby chwalą stosunek jakości do ceny.': '2 reviewers praise the value for money.',
  'Jedna osoba docenia wygodę i tryb otoczenia.': 'One likes the comfort and ambient mode.',
  'Jednej osobie słuchawki zsuwały się z głowy.': 'The headphones slipped off one reviewer’s head.',
}

// Restrict dynamic replacements to complete, known templates. Keep monetary
// amounts in the same zł format as the offer and its confirmation screen.
const patterns: [RegExp, string][] = [
  [/^Sprawdzono 1 ofertę$/, '1 offer checked'],
  [/^Sprawdzono (\d+) ofert[y]?$/, '$1 offers checked'],
  [/^od ([\d\s,]+zł)$/, 'from $1'],
  [/^Od ([\d\s,]+zł) w katalogu$/, 'From $1 in the catalogue'],
  [/^([Dd])ostawa ([\d\s,]+zł)$/, 'Shipping $2'],
  [/^symulacja 1 dzień$/, '1 day simulated'],
  [/^symulacja (\d+) dni$/, '$1 days simulated'],
  [/^po użyciu karty dopłata ([\d\s,]+zł)$/, '$1 due after gift card'],
  [/^([\d\s,]+zł) poniżej kolejnej ceny$/, '$1 below the next price'],
  [/^([\d\s,]+zł) powyżej najniższej ceny$/, '$1 above the lowest price'],
  [/^([\d\s,]+zł) przed użyciem karty$/, '$1 before gift card'],
  [/^([\d\s,]+zł) z ([\d\s,]+zł)$/, '$1 of $2'],
  [/^(\d+) z (\d+)$/, '$1 of $2'],
  [/^(\d+)% taniej$/, '$1% off'],
  [/^wybrano (.+)$/, 'selected $1'],
  [/^Karta (.+) z linkiem do słuchawek$/, '$1 gift card with a headphones link'],
  [/^Karta (.+)$/, 'Gift card $1'],
  [/^Czeka oferta za ([\d\s,]+zł)$/, 'Pending offer of $1'],
  [/^Odrzucono ([\d\s,]+zł)$/, 'Rejected $1'],
  [/^([\d\s,]+zł) i ([\d\s,]+zł)$/, '$1 and $2'],
  [/^(.+) proponuje$/, '$1 offers'],
  [/^Zablokowano przelew ([\d\s,]+zł)$/, 'Blocked transfer of $1'],
  [/^razem ([\d\s,]+zł)$/, 'total $1'],
  [/^Nowy w (.+)$/, 'New at $1'],
  [/^o ([\d\s,]+zł) mniej$/, '$1 less'],
  [/^Zatwierdź propozycję za ([\d\s,]+zł)$/, 'Approve the $1 offer'],
  [/^Uzgodniono ([\d\s,]+zł) bez zakupu$/, '$1 agreed, no purchase'],
  [/^Do (\d+) h odtwarzania$/, 'Up to $1 h of playback'],
  [/^Do (\d+) h pracy$/, 'Up to $1 h of use'],
  [/^Do (\d+) h z ANC$/, 'Up to $1 h with ANC'],
  [/^(\d+ GB) pamięci$/, '$1 memory'],
  [/^Koła (\d+) cali$/, '$1-inch wheels'],
  [/^Zapis z (\d{2}\.\d{2}\.\d{4})$/, 'Saved on $1'],
  [/^Cena w sklepie (.+) zmieniła się z ([\d\s,]+zł) na ([\d\s,]+zł)\. Porównaj oferty ponownie\. Nie pobrano pieniędzy\.$/,
    'The price at $1 changed from $2 to $3. Compare offers again. No charge was made.'],
]

const parts: Record<string, string> = {
  'Liczba wyników': 'Results', 'Wyniki': 'Results', 'Dzisiaj': 'Today', 'sprawdź ponownie': 'check again',
  'Sprawdzone sklepy': 'Stores checked', 'Odczyty ze stron sklepów': 'Store prices checked',
  'Odnośniki do ofert': 'Offer links', 'Oceny': 'Ratings', 'Wybrano inny sklep': 'Different store selected',
}

function translatePart(text: string): string {
  if (Object.hasOwn(copy, text)) return copy[text]!
  if (Object.hasOwn(parts, text)) return parts[text]!
  if (/^[\d,]+\/5$/.test(text)) return text.replace(',', '.')
  if (/^liczba ocen [\d\s]+$/.test(text)) {
    const count = text.slice('liczba ocen '.length).replace(/\s/g, '')
    return count + (count === '1' ? ' rating' : ' ratings')
  }
  for (const [pattern, translation] of patterns) {
    if (pattern.test(text)) return text.replace(pattern, translation)
  }
  return serverText(text)
}

export function inspectorText(text: string): string {
  if (!text || language() === 'pl') return text
  if (Object.hasOwn(copy, text)) return copy[text]!
  const translated = serverText(text)
  if (translated !== text) return translated
  return text.split(' · ').map(translatePart).join(' · ')
}
