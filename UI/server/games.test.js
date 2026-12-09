import { describe, it, expect } from 'vitest'
import { buildBoard, legalMoves, replay, assignControllers, MAX_PLAYERS } from '../src/game/index.js'
import { adjacency } from '../src/OGmap.js'
import { createGameService, viewFor } from './games.js'
import { memoryStore } from './store.js'

const board = buildBoard(adjacency)
const service = () => createGameService({ store: memoryStore(), board, seed: () => 1234 })

// Creates a started game: host is Mr X, `n` detective players.
function startedGame(n = 1) {
  const g = service()
  const host = g.create('Host')
  const code = host.game.code
  g.setRole(code, host.member.token, 'mrX')
  const dets = []
  for (let i = 0; i < n; i++) {
    const { member } = g.join(code, `Det${i}`)
    g.setRole(code, member.token, 'detective')
    dets.push(member)
  }
  g.start(code, host.member.token)
  return { g, code, host: host.member, dets }
}

// Token of whoever controls the player to move.
function tokenToMove(g, code, game) {
  const id = game.controllers[game.state.turn]
  return game.members.find(m => m.id === id).token
}

describe('lobby', () => {
  it('creates a game with the creator as host', () => {
    const g = service()
    const { game, member } = g.create('  Alice  ')
    expect(game.code).toMatch(/^[A-Z2-9]{5}$/)
    expect(member.name).toBe('Alice')
    expect(game.hostId).toBe(member.id)
    expect(game.status).toBe('lobby')
  })

  it('lets up to 6 players join, rejects duplicates and bad names', () => {
    const g = service()
    const { game } = g.create('A')
    for (let i = 2; i <= MAX_PLAYERS; i++) g.join(game.code.toLowerCase(), `P${i}`)
    expect(() => g.join(game.code, 'P7')).toThrow(/full/)
    const g2 = service()
    const { game: other } = g2.create('A')
    expect(() => g2.join(other.code, 'a')).toThrow(/taken/)
    expect(() => g2.join(other.code, '   ')).toThrow(/name/)
    expect(() => g2.join(other.code, 'x'.repeat(21))).toThrow(/at most/)
    expect(() => g2.join('ZZZZZ', 'B')).toThrow(/No game/)
  })

  it('allows only one Mr X', () => {
    const g = service()
    const { game, member: a } = g.create('A')
    const { member: b } = g.join(game.code, 'B')
    g.setRole(game.code, a.token, 'mrX')
    expect(() => g.setRole(game.code, b.token, 'mrX')).toThrow(/already Mr X/)
    g.setRole(game.code, a.token, 'detective')
    g.setRole(game.code, b.token, 'mrX')
  })

  it('needs 2+ players, a Mr X, a detective and everyone seated; only the host starts', () => {
    const g = service()
    const { game, member: a } = g.create('A')
    const code = game.code
    g.setRole(code, a.token, 'mrX')
    expect(() => g.start(code, a.token)).toThrow(/at least 2/)
    const { member: b } = g.join(code, 'B')
    expect(() => g.start(code, a.token)).toThrow(/pick a side/)
    g.setRole(code, b.token, 'detective')
    expect(() => g.start(code, b.token)).toThrow(/host/)
    const started = g.start(code, a.token)
    expect(started.status).toBe('playing')
    expect(() => g.join(code, 'C')).toThrow(/started/)
    expect(() => g.setRole(code, b.token, 'mrX')).toThrow(/started/)
  })

  it('host can remove players in the lobby', () => {
    const g = service()
    const { game, member: a } = g.create('A')
    const { member: b } = g.join(game.code, 'B')
    expect(() => g.kick(game.code, b.token, a.id)).toThrow(/host/)
    expect(g.kick(game.code, a.token, b.id).members).toHaveLength(1)
    expect(() => g.access(game.code, b.token)).toThrow(/not in this game/)
  })
})

describe('seats', () => {
  it('spreads 5 detectives round-robin over detective players', () => {
    const members = [
      { id: 1, role: 'detective' }, { id: 2, role: 'mrX' }, { id: 3, role: 'detective' },
    ]
    expect(assignControllers(members)).toEqual([2, 1, 3, 1, 3, 1])
  })
})

describe('playing', () => {
  it('only the controller of the player to move can move, and only legally', () => {
    const { g, code, host, dets } = startedGame(2)
    let game = g.access(code, host.token).game
    expect(game.state.turn).toBe(0)
    const move = legalMoves(board, game.state).find(m => !m.double)
    expect(() => g.move(code, dets[0].token, move)).toThrow(/not your turn/)
    expect(() => g.move(code, host.token, { to: 999, ticket: 'taxi' })).toThrow(/not allowed/)
    game = g.move(code, host.token, move)
    expect(game.state.turn).toBe(1)
    expect(game.moves).toEqual([{ player: 0, ...move }])
  })

  it('plays a full game to the end, and the record replays to the same state', () => {
    const { g, code, host } = startedGame(3)
    let game = g.access(code, host.token).game
    let i = 0
    while (game.status === 'playing') {
      const moves = legalMoves(board, game.state)
      game = g.move(code, tokenToMove(g, code, game), moves[(i++ * 7) % moves.length])
    }
    expect(game.status).toBe('finished')
    const rec = g.record(code, host.token)
    expect(replay(board, rec)).toEqual(game.state)
  })
})

describe('views', () => {
  it('detectives never see Mr X position or the seed; Mr X does', () => {
    const { g, code, host, dets } = startedGame(1)
    let game = g.access(code, host.token).game
    const move = legalMoves(board, game.state).find(m => !m.double)
    game = g.move(code, host.token, move)

    const detView = viewFor(game, game.members.find(m => m.id === dets[0].id), board)
    expect(detView.state.players[0].position).toBeNull()
    expect(detView.state.mrXLog[0].position).toBeNull()
    expect(detView.seed).toBeNull()
    expect(JSON.stringify(detView)).not.toContain('token')
    expect(detView.legalMoves.length).toBeGreaterThan(0) // detective 1 to move

    const mrXView = viewFor(game, game.members.find(m => m.id === host.id), board)
    expect(mrXView.state.players[0].position).toBe(move.to)
    expect(mrXView.seed).toBe(1234)
    expect(mrXView.legalMoves).toEqual([])
  })
})
