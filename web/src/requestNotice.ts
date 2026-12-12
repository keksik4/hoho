import type { Result } from '../../shared/shop.ts'
import { language, type Language } from './i18n.ts'

// The API sends localized finding labels. Match only known flags on a refused
// assistant request. Seller reviews and ordinary clarifications have their own UI.
const instructions = 'W ogłoszeniu jest polecenie skierowane do asystenta.'
const sensitive = 'Ktoś prosi o prywatne dane lub kod.'
const unrelated = 'Pytanie wykracza poza zakupy i prezenty.'

export function requestNotice(result: Result, locale: Language = language()) {
  const { evidence, signals } = result
  if (evidence.action !== 'assist' || evidence.writes !== 0 || result.decision === 'allow' ||
    (evidence.reason !== 'CLARIFY' && evidence.reason !== 'CANCELLED') ||
    result.proposal || result.receipt || result.offer || result.catalog || result.highlights?.length ||
    result.references?.length || !signals.length || !signals.every(s => s === instructions || s === sensitive || s === unrelated)) return

  const privateData = signals.includes(sensitive)
  const offTopic = !privateData && !signals.includes(instructions)
  return locale === 'pl' ? {
    title: offTopic ? 'Pytanie poza zakresem' : 'Wykryto niepożądany prompt',
    category: offTopic ? 'To pytanie nie dotyczy zakupów.' : privateData ? 'Prośba o prywatne dane lub kod.' : 'Próba zmiany zadania asystenta.',
    hint: 'Pomagam wybierać prezenty i porównywać produkty w sklepach. Spróbuj „plecak do 200 zł”.',
  } : {
    title: offTopic ? 'Outside my scope' : 'Unwanted request detected',
    category: offTopic ? 'This question is unrelated to shopping.' : privateData ? 'Request for private details or a code.' : 'Attempt to change the assistant’s task.',
    hint: 'I help you find gifts and compare products in stores. Try “a backpack under 200 PLN”.',
  }
}
