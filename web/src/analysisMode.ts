// The server reports the active analyser on the initial state, before React mounts the workspace.
let local = false
export const isLocalMode = () => local
export function trackMode(headers: Headers) {
  local = headers.get('X-sHoHop-Analyzer') === 'local'
}
