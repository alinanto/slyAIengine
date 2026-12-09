// Online play: API calls, WebSocket URL and saved seats (localStorage).
const API = `${import.meta.env.BASE_URL}api`

async function call(method, path, { token, body } = {}) {
  const headers = {}
  if (token) headers['X-Player-Token'] = token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw Object.assign(new Error('Cannot reach the game server'), { status: 0 })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || `Server error (${res.status})`), { status: res.status })
  return data
}

export const api = {
  create: (name) => call('POST', '/games', { body: { name } }),
  join: (code, name) => call('POST', `/games/${code}/join`, { body: { name } }),
  view: (code, token) => call('GET', `/games/${code}`, { token }),
  role: (code, token, role) => call('POST', `/games/${code}/role`, { token, body: { role } }),
  kick: (code, token, memberId) => call('POST', `/games/${code}/kick`, { token, body: { memberId } }),
  start: (code, token) => call('POST', `/games/${code}/start`, { token, body: {} }),
  move: (code, token, move) => call('POST', `/games/${code}/move`, { token, body: move }),
  record: (code, token) => call('GET', `/games/${code}/record`, { token }),
}

export function socketUrl(code, token) {
  const url = new URL(`${API}/ws`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('code', code)
  url.searchParams.set('token', token)
  return url.href
}

// Personal link that restores a seat on another device.
export function seatLink(code, token) {
  const url = new URL(window.location.href)
  url.search = new URLSearchParams({ game: code, t: token }).toString()
  return url.href
}

export function inviteLink(code) {
  const url = new URL(window.location.href)
  url.search = new URLSearchParams({ game: code }).toString()
  return url.href
}

const KEY = 'sy.sessions'
const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
}
const write = (all) => localStorage.setItem(KEY, JSON.stringify(all))

// Seats this browser holds: { [code]: { token, name, savedAt } }.
export const sessions = {
  all: () => Object.entries(read()).map(([code, s]) => ({ code, ...s })).sort((a, b) => b.savedAt - a.savedAt),
  get: (code) => read()[code] ?? null,
  save: (code, token, name) => write({ ...read(), [code]: { token, name, savedAt: Date.now() } }),
  remove: (code) => { const all = read(); delete all[code]; write(all) },
}

export const savedName = {
  get: () => localStorage.getItem('sy.name') || '',
  set: (n) => localStorage.setItem('sy.name', n),
}
