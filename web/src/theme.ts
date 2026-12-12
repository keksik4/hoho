export type Season = 'winter' | 'classic'
const key = 'shohop.appearance.v1'

// A visual preference only. Switching the theme never changes the active request.
export function readSeason(): Season {
  try { return localStorage.getItem(key) === 'classic' ? 'classic' : 'winter' }
  catch { return 'winter' }
}

export function paintSeason(season: Season) {
  document.documentElement.dataset.season = season
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (icon) icon.href = season === 'winter' ? '/safe-shohop.svg' : '/safe-shohop-classic.svg'
  if (color) color.content = season === 'winter' ? '#fffaf4' : '#f7f8fb'
}

export function rememberSeason(season: Season) {
  try { localStorage.setItem(key, season) }
  catch { /* Still usable until reload in browsers that block local storage. */ }
}
