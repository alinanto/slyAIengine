// Scotland Yard online server: JSON API + WebSocket push.
//
//   POST /api/games                 { name }            -> { code, token, view }
//   POST /api/games/:code/join      { name }            -> { code, token, view }
//   GET  /api/games/:code                               -> view
//   POST /api/games/:code/role      { role }            -> view   ('mrX' | 'detective' | null)
//   POST /api/games/:code/kick      { memberId }        -> view   (host, lobby only)
//   POST /api/games/:code/start                         -> view   (host)
//   POST /api/games/:code/move      { to, ticket, double? } -> view
//   GET  /api/games/:code/record                        -> full game record (finished games)
//   WS   /api/ws?code=..&token=..   server sends { type: 'view', view } on connect and on every change
//
// The player token goes in the `X-Player-Token` header. Env: PORT (8787),
// HOST (127.0.0.1), DB_PATH (server/data/games.sqlite).
import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { buildBoard } from '../src/game/index.js'
import { adjacency } from '../src/OGmap.js'
import { createGameService, viewFor, GameError } from './games.js'
import { sqliteStore } from './store.js'

const here = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '127.0.0.1'
const DB_PATH = resolve(process.env.DB_PATH || `${here}/data/games.sqlite`)
const MAX_BODY = 8 * 1024

const board = buildBoard(adjacency)
mkdirSync(dirname(DB_PATH), { recursive: true })
const store = await sqliteStore(DB_PATH)
const games = createGameService({ store, board })

// code -> Set<socket>; each socket carries { memberId }.
const rooms = new Map()

function onlineIds(code) {
  return new Set([...(rooms.get(code) ?? [])].map(ws => ws.memberId))
}

// Sends every connected player their own view of the game.
function broadcast(game) {
  const sockets = rooms.get(game.code)
  if (!sockets) return
  const online = onlineIds(game.code)
  for (const ws of sockets) {
    const member = game.members.find(m => m.id === ws.memberId)
    if (!member) { ws.close(4003, 'removed'); continue }
    ws.send(JSON.stringify({ type: 'view', view: viewFor(game, member, board, online) }))
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((ok, bad) => {
    let size = 0
    const chunks = []
    req.on('data', c => {
      size += c.length
      if (size > MAX_BODY) { bad(new GameError(413, 'Request too large')); req.destroy() }
      else chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) return ok({})
      try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { bad(new GameError(400, 'Bad JSON')) }
    })
    req.on('error', bad)
  })
}

const viewOf = (game, token) => {
  const member = game.members.find(m => m.token === token)
  return viewFor(game, member, board, onlineIds(game.code))
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x')
  const parts = url.pathname.replace(/\/+$/, '').split('/').filter(Boolean) // ['api','games',code,action]
  if (parts[0] !== 'api' || parts[1] !== 'games') return send(res, 404, { error: 'Not found' })
  const token = req.headers['x-player-token']
  const [, , code, action] = parts
  const method = req.method

  if (method === 'POST' && !code) {
    const { name } = await readBody(req)
    const { game, member } = games.create(name)
    return send(res, 201, { code: game.code, token: member.token, view: viewFor(game, member, board) })
  }
  if (method === 'POST' && action === 'join') {
    const { name } = await readBody(req)
    const { game, member } = games.join(code, name)
    broadcast(game)
    return send(res, 200, { code: game.code, token: member.token, view: viewFor(game, member, board, onlineIds(game.code)) })
  }
  if (method === 'GET' && code && !action) {
    const { game, member } = games.access(code, token)
    return send(res, 200, viewFor(game, member, board, onlineIds(game.code)))
  }
  if (method === 'GET' && action === 'record') {
    return send(res, 200, games.record(code, token))
  }
  if (method === 'POST' && ['role', 'kick', 'start', 'move'].includes(action)) {
    const body = await readBody(req)
    const game =
      action === 'role' ? games.setRole(code, token, body.role ?? null)
      : action === 'kick' ? games.kick(code, token, Number(body.memberId))
      : action === 'start' ? games.start(code, token)
      : games.move(code, token, body)
    broadcast(game)
    return send(res, 200, viewOf(game, token))
  }
  return send(res, 404, { error: 'Not found' })
}

const server = createServer((req, res) => {
  handle(req, res).catch(err => {
    if (err instanceof GameError) return send(res, err.status, { error: err.message })
    console.error(err)
    send(res, 500, { error: 'Server error' })
  })
})

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname.replace(/\/+$/, '') !== '/api/ws') return socket.destroy()
  let access
  try {
    access = games.access(url.searchParams.get('code'), url.searchParams.get('token'))
  } catch {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
    return socket.destroy()
  }
  wss.handleUpgrade(req, socket, head, ws => {
    const { game, member } = access
    ws.memberId = member.id
    ws.isAlive = true
    ws.on('pong', () => { ws.isAlive = true })
    if (!rooms.has(game.code)) rooms.set(game.code, new Set())
    rooms.get(game.code).add(ws)
    broadcast(game) // updates everyone's online list, including this socket's first view
    ws.on('close', () => {
      const room = rooms.get(game.code)
      room?.delete(ws)
      if (room?.size === 0) rooms.delete(game.code)
      else {
        try { broadcast(games.access(game.code, member.token).game) } catch { /* member removed */ }
      }
    })
  })
})

// Drop dead connections and keep proxies from timing out idle sockets.
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue }
    ws.isAlive = false
    ws.ping()
  }
}, 30_000)

server.listen(PORT, HOST, () => console.log(`Scotland Yard server on http://${HOST}:${PORT} (db ${DB_PATH})`))

function shutdown() {
  clearInterval(heartbeat)
  for (const ws of wss.clients) ws.close(1001, 'server restarting')
  server.close(() => { store.close(); process.exit(0) })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
