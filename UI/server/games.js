// Online game rooms: lobby, seats, moves and per-player views.
// Pure logic over a `store` ({ get(code), put(game) }); no HTTP here.
import { randomBytes, randomInt } from 'node:crypto'
import {
  MAX_PLAYERS, newGame, legalMoves, applyMove, observe, lobbyProblem, assignControllers,
} from '../src/game/index.js'

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L
const CODE_LENGTH = 5
const NAME_MAX = 20

export class GameError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const fail = (status, message) => { throw new GameError(status, message) }

function cleanName(name) {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ')
  if (!n) fail(400, 'Enter a name')
  if (n.length > NAME_MAX) fail(400, `Names are at most ${NAME_MAX} characters`)
  return n
}

const newToken = () => randomBytes(18).toString('base64url')
const newCode = () => Array.from({ length: CODE_LENGTH },
  () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')

export function createGameService({ store, board, now = () => Date.now(), seed = () => randomInt(2 ** 31) }) {
  function load(code) {
    const game = store.get(String(code ?? '').toUpperCase())
    if (!game) fail(404, 'No game with that code')
    return game
  }

  function memberOf(game, token) {
    const m = token && game.members.find(x => x.token === token)
    if (!m) fail(403, 'You are not in this game')
    return m
  }

  function save(game) {
    game.updatedAt = now()
    store.put(game)
    return game
  }

  function addMember(game, name) {
    const member = { id: game.nextMemberId++, name: cleanName(name), token: newToken(), role: null }
    game.members.push(member)
    return member
  }

  return {
    create(name) {
      let code
      do code = newCode(); while (store.get(code))
      const game = {
        code, status: 'lobby', createdAt: now(), updatedAt: now(),
        nextMemberId: 1, hostId: 1, members: [],
        seed: null, controllers: null, start: null, moves: [], state: null,
      }
      const member = addMember(game, name)
      save(game)
      return { game, member }
    },

    join(code, name) {
      const game = load(code)
      if (game.status !== 'lobby') fail(409, 'This game has already started')
      if (game.members.length >= MAX_PLAYERS) fail(409, `This game is full (${MAX_PLAYERS} players)`)
      const n = cleanName(name)
      if (game.members.some(m => m.name.toLowerCase() === n.toLowerCase())) fail(409, 'That name is taken in this game')
      const member = addMember(game, n)
      save(game)
      return { game, member }
    },

    // Returns { game, member } for a token (used for views and sockets).
    access(code, token) {
      const game = load(code)
      return { game, member: memberOf(game, token) }
    },

    setRole(code, token, role) {
      const game = load(code)
      const me = memberOf(game, token)
      if (game.status !== 'lobby') fail(409, 'The game has already started')
      if (!['mrX', 'detective', null].includes(role)) fail(400, 'Unknown role')
      if (role === 'mrX' && game.members.some(m => m !== me && m.role === 'mrX')) fail(409, 'Someone is already Mr X')
      me.role = role
      return save(game)
    },

    kick(code, token, memberId) {
      const game = load(code)
      const me = memberOf(game, token)
      if (game.status !== 'lobby') fail(409, 'The game has already started')
      if (me.id !== game.hostId) fail(403, 'Only the host can remove players')
      if (memberId === me.id) fail(400, 'The host cannot remove themselves')
      const before = game.members.length
      game.members = game.members.filter(m => m.id !== memberId)
      if (game.members.length === before) fail(404, 'No such player')
      return save(game)
    },

    start(code, token) {
      const game = load(code)
      const me = memberOf(game, token)
      if (game.status !== 'lobby') fail(409, 'The game has already started')
      if (me.id !== game.hostId) fail(403, 'Only the host can start the game')
      const problem = lobbyProblem(game.members)
      if (problem) fail(409, problem)

      game.seed = seed()
      game.state = newGame({ seed: game.seed })
      game.start = structuredClone(game.state)
      game.controllers = assignControllers(game.members, game.state.players.length - 1)
      game.status = 'playing'
      return save(game)
    },

    move(code, token, move) {
      const game = load(code)
      const me = memberOf(game, token)
      if (game.status !== 'playing') fail(409, 'The game is not in progress')
      if (game.controllers[game.state.turn] !== me.id) fail(403, 'It is not your turn')
      const m = { to: Number(move?.to), ticket: String(move?.ticket ?? '') }
      if (move?.double) m.double = true
      const player = game.state.turn
      try {
        game.state = applyMove(board, game.state, m)
      } catch {
        fail(400, 'That move is not allowed')
      }
      game.moves.push({ player, ...m })
      if (game.state.winner) game.status = 'finished'
      return save(game)
    },

    // Full record ({ start, moves, seed, winner }), only once the game is over.
    record(code, token) {
      const game = load(code)
      memberOf(game, token)
      if (game.status !== 'finished') fail(409, 'The record is available when the game is over')
      return { code: game.code, seed: game.seed, start: game.start, moves: game.moves, winner: game.state.winner }
    },
  }
}

// What `member` may see. Mr X's player sees the full state; detectives get
// the detective observation (and no seed, which would reveal his start).
export function viewFor(game, member, board, online = new Set()) {
  const side = member.role === 'mrX' ? 'mrX' : 'detectives'
  const playing = game.status !== 'lobby'
  const seesAll = side === 'mrX' || game.status === 'finished'
  const myTurn = game.status === 'playing' && game.controllers[game.state.turn] === member.id
  return {
    code: game.code,
    status: game.status,
    hostId: game.hostId,
    members: game.members.map(m => ({ id: m.id, name: m.name, role: m.role, online: online.has(m.id) })),
    me: { id: member.id, name: member.name, role: member.role },
    controllers: game.controllers,
    state: playing ? observe(game.state, seesAll ? 'mrX' : 'detectives') : null,
    legalMoves: myTurn ? legalMoves(board, game.state) : [],
    seed: seesAll ? game.seed : null,
    updatedAt: game.updatedAt,
  }
}
