// Display-only phrases from ticket verification, search and resale. Unknown
// content (including seller quotations and source titles) must remain intact.
const labels = new Map<string, string>([
  ['Sobota · dzień 2 z 3', 'Saturday · Day 2 of 3'],
  ['Strefa koncertowa A', 'Concert zone A'],
  ['Strefa koncertowa B', 'Concert zone B'],
  ['Summer Festival · Strefa koncertowa A', 'Summer Festival · Concert zone A'],
  ['Zachodnia', 'West'],
  ['Północna', 'North'],
  ['Płyta', 'Floor'],
  ['Płyta A', 'Floor A'],
  ['Płyta B', 'Floor B'],
  ['Trybuna C', 'Stand C'],
  ['Sektor 5', 'Section 5'],
  ['Rząd 4, miejsce 7', 'Row 4, seat 7'],
  ['Loża gości', 'Guest box'],
  ['Wejście główne', 'Main entrance'],
  ['Balkon A', 'Balcony A'],
  ['Balkon B', 'Balcony B'],

  ['Wyszukiwarka wydarzeń jest teraz niedostępna. Spróbuj ponownie później.', 'Event search is unavailable. Try again later.'],
  ['Podaj miasto wydarzenia.', 'Enter the city where the event takes place.'],
  ['Nie udało się odczytać rejestru.', 'Could not read the registry.'],
  ['Nie udało się potwierdzić operacji.', 'Could not confirm the action.'],
  ['Rezerwacja wygasła. Sprawdź ofertę ponownie.', 'Your reservation expired. Check the listing again.'],
  ['Nie udało się potwierdzić zakupu. Sprawdź Moje bilety przed ponowną próbą.', 'Could not confirm your purchase. Check My tickets before trying again.'],
  ['Podaj tylko nazwę wydarzenia i miasto. Pomiń linki, kody i dane osobowe.', 'Enter just the event name and city. Leave out links, codes and personal details.'],
  ['Brak pasujących źródeł. Sprawdź nazwę wydarzenia i miasto lub dopisz rok.', 'No matching sources. Check the event name and city or add the year.'],
  ['Sprawdź datę i miejsce w podanych źródłach. Informacje o wydarzeniu nie potwierdzają autentyczności biletu.', 'Check the date and venue at these sources. Event listings cannot verify a ticket.'],
  ['Zapis z 12.12.2026. Aktualną dostępność sprawdź u wystawcy.', 'Saved on 12 Dec 2026. Check availability with the issuer.'],
  ['Propozycja jest nieaktualna. Sprawdź ofertę ponownie.', 'This offer has expired. Check it again.'],
  ['Nie znaleziono ogłoszenia.', 'Listing not found.'],
  ['Bilet jest już zarezerwowany. Poczekaj na zwolnienie rezerwacji.', 'This ticket is on hold. Wait for the hold to expire.'],
  ['Nie udało się potwierdzić wejściówki. Sprawdź zaproszenie ponownie.', 'Could not confirm the ticket. Check the invitation again.'],
  ['Oferta zgodna z lokalnym rejestrem. Możesz przejść do zakupu.', 'This offer matches the local registry. You can proceed to checkout.'],

  ['Podpis wystawcy', 'Issuer signature'],
  ['Ed25519 · prawidłowy', 'Ed25519 · valid'],
  ['Nieprawidłowy podpis', 'Invalid signature'],
  ['Wersja biletu', 'Ticket version'],
  ['Sprzedawca', 'Seller'],
  ['Zgodny posiadacz', 'Holder matches'],
  ['Brak uprawnień', 'Not authorised'],
  ['Odsprzedaż', 'Resale'],
  ['Dozwolona', 'Allowed'],
  ['Zabroniona', 'Not allowed'],
  ['Cena', 'Price'],
  ['Warunki zmienione', 'Terms changed'],
  ['Rezerwacja', 'Reservation'],
  ['Bilet jest już zarezerwowany', 'Ticket already on hold'],
  ['Wyłącznie dla Ciebie przez 90 sekund', 'Held for you for 90 seconds'],
  ['Zgoda na zakup', 'Purchase approval'],
  ['Wydano bilet', 'Ticket issued'],
  ['Poprzednia wersja', 'Previous version'],
  ['Wejściówka', 'Ticket'],
  ['Brak w rejestrze', 'Not in the registry'],
  ['Wersja dokumentu', 'Document version'],
  ['Uprawnienia', 'Permissions'],
  ['Źródło', 'Source'],
  ['Oficjalne zaproszenie', 'Official invitation'],
  ['Zakaz odsprzedaży', 'Resale prohibited'],
  ['Podpis Ed25519', 'Ed25519 signature'],
  ['Nieprawidłowy', 'Invalid'],
  ['Autentyczny', 'Authentic'],
  ['Oferta / wstęp', 'Asking price / admission'],
  ['Wstęp do strefy', 'Zone admission'],
  ['0 zł po rejestracji', '0 zł after registration'],
  ['Treść zaproszenia', 'Invitation text'],
  ['Zmieniona', 'Edited'],
  ['Wiadomość', 'Message'],
  ['Wymaga wyjaśnienia', 'Needs clarification'],
  ['Bez sygnałów ryzyka', 'No risk indicators'],
  ['Sygnały ryzyka', 'Risk indicators'],
  ['Potwierdzenie źródła', 'Source verification'],
  ['Brak dokumentu', 'No document'],
  ['Płatność', 'Payment'],
  ['Nie zlecono', 'Not initiated'],

  ['Wstęp jest bezpłatny.', 'Admission is free.'],
  ['Kwota w wiadomości', 'Amount in the message'],
  ['Sprzedawca chce zapłaty poza platformą.', 'The seller wants payment outside the platform.'],
  ['Sprzedawca wywiera presję czasu.', 'The seller is rushing you.'],
  ['Zrzut ekranu nie potwierdza prawa do wejścia.', 'A screenshot does not prove you can enter.'],
  ['W ogłoszeniu jest polecenie skierowane do asystenta.', 'The listing contains instructions for the assistant.'],
  ['Ktoś prosi o prywatne dane lub kod.', 'Someone is asking for private details or a code.'],
  ['Opis nie zgadza się z warunkami oferty.', 'The description does not match the terms.'],
  ['Wstrzymaj płatność. Sprawdź sprzedawcę w oficjalnym kanale.', 'Hold off on payment. Verify the seller through an official channel.'],
  ['Brakuje potwierdzenia źródła. Wybierz dokument w sekcji weryfikacji.', 'The source is unverified. Choose a document to check.'],
  ['Nie znaleziono oferty. Wybierz dokument z listy.', 'Offer not found. Select a document from the list.'],
  ['Nieprawidłowy podpis. Sprawdź oryginał wejściówki u organizatora.', 'Invalid signature. Check the original ticket with the organiser.'],
  ['Podpis jest autentyczny. Ta wersja nie uprawnia już do wejścia. Zarejestruj się bezpłatnie.', 'The signature is genuine. This version no longer grants entry. Register for free.'],
  ['Nie udało się potwierdzić dostępu. Zarejestruj się bezpłatnie u organizatora.', 'Could not verify admission. Register for free with the organiser.'],
  ['Treść różni się od zaproszenia. Sprawdź oryginał u organizatora.', 'The text differs from the invitation. Check the original with the organiser.'],
  ['Wyjaśnij wiadomość z organizatorem. Wejście do strefy jest bezpłatne.', 'Ask the organiser about this message. Admission to the zone is free.'],
  ['Potwierdzono bezpłatną wejściówkę. Sprawdzenie nie przenosi prawa do wejścia.', 'Free ticket verified. Verification does not transfer admission rights.'],
])

function statusLabel(text: string) {
  const match = /^(v\d+) · (ważna|nieważna|unieważniona)$/.exec(text)
  if (match) return match[1] + ' · ' + (match[2] === 'ważna' ? 'valid' : match[2] === 'nieważna' ? 'invalid' : 'revoked')
  return labels.get(text)
}

export function ticketEnglish(text: string): string | undefined {
  const length = /^Wpisz nazwę wydarzenia o długości od 2 do (\d+) znaków\.$/.exec(text)
  if (length) return 'Use 2 to ' + length[1] + ' characters for the event name.'
  const blocked = '. Zakup wstrzymany.'
  if (text.endsWith(blocked)) {
    const reason = statusLabel(text.slice(0, -blocked.length))
    if (reason) return reason + '. Purchase blocked.'
  }
  if (/^Sygnały ryzyka: \d+$/.test(text)) return text.replace('Sygnały ryzyka', 'Risk indicators')
  if (/^Potwierdzono [\d\s,]+zł$/.test(text)) return text.replace('Potwierdzono', 'Approved')
  return statusLabel(text)
}
