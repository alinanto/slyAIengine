import { describe, it, expect } from 'vitest'
import {
  buildBoard, newGame, legalMoves, applyMove, createRng,
  MRX_START_POSITIONS, DETECTIVE_START_POSITIONS, TOTAL_ROUNDS,
} from './index.js'
import { adjacency, nodePositions } from '../OGmap.jsx'

// Small test graph (edges listed one way; buildBoard makes them symmetric):
//   1 -taxi- 2 -taxi- 3,  1 -bus- 3,  2 -ferry- 4,  3 -underground- 5,
//   4 -taxi- 5 -taxi- 6,  7 -taxi- 8 (separate component)
const small = buildBoard({
  1: [[2, 1], [3, 2]],
  2: [[3, 1], [4, 5]],
  3: [[5, 4]],
  4: [[5, 1]],
  5: [[6, 1]],
  7: [[8, 1]],
})

const has = (moves, m) => moves.some(x =>
  x.to === m.to && x.ticket === m.ticket && !!x.double === !!m.double)

describe('board', () => {
  it('makes edges symmetric and merges modes', () => {
    expect([...small[3].get(1)]).toEqual(['bus'])
    expect([...small[2].get(4)]).toEqual(['ferry'])
    const multi = buildBoard({ 1: [[2, 1]], 2: [[1, 2]] })
    expect(new Set(multi[1].get(2))).toEqual(new Set(['taxi', 'bus']))
  })

  it('real map: 199 connected stations, start positions exist', () => {
    const board = buildBoard(adjacency)
    expect(Object.keys(board)).toHaveLength(199)
    for (let id = 1; id <= 199; id++) {
      expect(board[id].size, `station ${id}`).toBeGreaterThan(0)
      expect(nodePositions[id], `position of ${id}`).toBeDefined()
    }
    for (const id of [...MRX_START_POSITIONS, ...DETECTIVE_START_POSITIONS]) {
      expect(board[id]).toBeDefined()
    }
  })

  it('real map: raw adjacency lists every edge in both directions', () => {
    const missing = []
    for (const [a, links] of Object.entries(adjacency)) {
      for (const [b, type] of links) {
        if (!adjacency[b]?.some(([c, t]) => c === Number(a) && t === type)) {
          missing.push(`${a}->${b} (type ${type})`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe('newGame', () => {
  it('is deterministic for a seed and uses distinct start cards', () => {
    const a = newGame({ seed: 42 }), b = newGame({ seed: 42 })
    expect(a).toEqual(b)
    const pos = a.players.map(p => p.position)
    expect(new Set(pos).size).toBe(6)
    expect(MRX_START_POSITIONS).toContain(pos[0])
    pos.slice(1).forEach(p => expect(DETECTIVE_START_POSITIONS).toContain(p))
  })

  it('deals standard tickets', () => {
    const s = newGame({ seed: 1 })
    expect(s.players[0].tickets).toEqual({ taxi: 4, bus: 3, underground: 3, black: 5, double: 2 })
    expect(s.players[1].tickets).toEqual({ taxi: 10, bus: 8, underground: 4, black: 0, double: 0 })
    expect(s.turn).toBe(0)
    expect(s.winner).toBeNull()
  })
})

describe('legal moves', () => {
  it('detectives cannot use ferry or tickets they lack', () => {
    const s = newGame({ positions: [7, 2] })
    s.turn = 1
    s.players[1].tickets.taxi = 0
    expect(legalMoves(small, s)).toEqual([])
    s.players[1].tickets.taxi = 1
    expect(legalMoves(small, s)).toEqual([{ to: 1, ticket: 'taxi' }, { to: 3, ticket: 'taxi' }])
  })

  it('detectives cannot share a station', () => {
    const s = newGame({ positions: [7, 1, 2] })
    s.turn = 1
    expect(legalMoves(small, s)).toEqual([{ to: 3, ticket: 'bus' }])
  })

  it('Mr X can use black tickets on any edge, including ferry, but not onto detectives', () => {
    const s = newGame({ positions: [2, 1] })
    const moves = legalMoves(small, s)
    expect(has(moves, { to: 4, ticket: 'black' })).toBe(true)
    expect(has(moves, { to: 3, ticket: 'taxi' })).toBe(true)
    expect(moves.some(m => m.to === 1)).toBe(false)
  })
})

describe('applying moves', () => {
  it('rejects illegal moves and does not mutate the input', () => {
    const s = newGame({ positions: [1, 6] })
    const before = structuredClone(s)
    expect(() => applyMove(small, s, { to: 5, ticket: 'taxi' })).toThrow(/Illegal/)
    applyMove(small, s, { to: 2, ticket: 'taxi' })
    expect(s).toEqual(before)
  })

  it('detective tickets go to Mr X, turn order advances', () => {
    let s = newGame({ positions: [1, 6, 3] })
    s = applyMove(small, s, { to: 2, ticket: 'taxi' })
    expect(s.turn).toBe(1)
    s = applyMove(small, s, { to: 5, ticket: 'taxi' })
    expect(s.players[0].tickets.taxi).toBe(4) // 4 - 1 + 1
    expect(s.players[1].tickets.taxi).toBe(9)
    expect(s.turn).toBe(2)
  })

  it('double move keeps the turn with Mr X for a second move', () => {
    let s = newGame({ positions: [1, 6] })
    s = applyMove(small, s, { to: 2, ticket: 'taxi', double: true })
    expect(s.turn).toBe(0)
    expect(s.doublePending).toBe(true)
    expect(s.players[0].tickets.double).toBe(1)
    expect(legalMoves(small, s).some(m => m.double)).toBe(false)
    s = applyMove(small, s, { to: 3, ticket: 'taxi' })
    expect(s.turn).toBe(1)
    expect(s.doublePending).toBe(false)
    expect(s.mrXLog.map(e => e.ticket)).toEqual(['taxi', 'taxi'])
  })

  it('Mr X is revealed on round 3', () => {
    let s = newGame({ positions: [1, 6] })
    s = applyMove(small, s, { to: 2, ticket: 'taxi', double: true })
    s = applyMove(small, s, { to: 3, ticket: 'taxi' })
    s = applyMove(small, s, { to: 5, ticket: 'taxi' }) // detective 6 -> 5
    s = applyMove(small, s, { to: 1, ticket: 'bus' })
    expect(s.mrXLog.map(e => e.revealed)).toEqual([false, false, true])
    expect(s.mrXLog[2].position).toBe(1)
  })
})

describe('game end', () => {
  it('detectives win by landing on Mr X', () => {
    let s = newGame({ positions: [1, 5] })
    s = applyMove(small, s, { to: 3, ticket: 'bus' })
    expect(s.winner).toBeNull()
    s = applyMove(small, s, { to: 3, ticket: 'underground' })
    expect(s.winner).toBe('detectives')
    expect(legalMoves(small, s)).toEqual([])
  })

  it('stuck detectives are skipped', () => {
    let s = newGame({ positions: [7, 1, 5] })
    s.players[1].tickets = { taxi: 0, bus: 0, underground: 0, black: 0, double: 0 }
    s = applyMove(small, s, { to: 8, ticket: 'taxi' })
    expect(s.turn).toBe(2)
  })

  it('Mr X wins when every detective is stuck', () => {
    let s = newGame({ positions: [7, 1] })
    s.players[1].tickets = { taxi: 0, bus: 0, underground: 0, black: 0, double: 0 }
    s = applyMove(small, s, { to: 8, ticket: 'taxi' })
    expect(s.winner).toBe('mrX')
  })

  it('detectives win when Mr X cannot move', () => {
    // Mr X walks into dead-end 6, detective then blocks its only exit (5).
    let s = newGame({ positions: [5, 3] })
    s = applyMove(small, s, { to: 6, ticket: 'taxi' })
    s = applyMove(small, s, { to: 5, ticket: 'underground' })
    expect(s.winner).toBe('detectives')
  })

  it(`Mr X wins after surviving ${TOTAL_ROUNDS} rounds`, () => {
    let s = newGame({ positions: [7, 1] })
    s.players[0].tickets.taxi = 100
    s.players[1].tickets.taxi = 100
    for (let r = 0; r < TOTAL_ROUNDS; r++) {
      expect(s.winner).toBeNull()
      s = applyMove(small, s, { to: s.players[0].position === 7 ? 8 : 7, ticket: 'taxi' })
      s = applyMove(small, s, { to: s.players[1].position === 1 ? 2 : 1, ticket: 'taxi' })
    }
    expect(s.mrXLog).toHaveLength(TOTAL_ROUNDS)
    expect(s.winner).toBe('mrX')
  })
})

describe('random playouts on the real map', () => {
  it('always terminate with a winner and keep invariants', () => {
    const board = buildBoard(adjacency)
    const rng = createRng(123)
    for (let g = 0; g < 200; g++) {
      let s = newGame({ seed: g })
      let steps = 0
      while (!s.winner) {
        const moves = legalMoves(board, s)
        expect(moves.length).toBeGreaterThan(0)
        s = applyMove(board, s, moves[Math.floor(rng() * moves.length)])
        const det = s.players.slice(1).map(p => p.position)
        expect(new Set(det).size).toBe(det.length)
        expect(++steps).toBeLessThan(500)
      }
      expect(s.mrXLog.length).toBeLessThanOrEqual(TOTAL_ROUNDS)
    }
  })
})
