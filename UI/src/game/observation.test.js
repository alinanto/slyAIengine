import { describe, it, expect } from 'vitest'
import { buildBoard, newGame, legalMoves, applyMove, createRng, observe, lastSeen, replay } from './index.js'
import { adjacency } from '../OGmap.js'

const board = buildBoard(adjacency)

// Plays `n` random legal moves, recording them.
function playRandom(seed, n) {
  const rng = createRng(seed)
  const start = newGame({ seed })
  let state = start
  const moves = []
  for (let i = 0; i < n && !state.winner; i++) {
    const options = legalMoves(board, state)
    const move = options[Math.floor(rng() * options.length)]
    moves.push({ player: state.turn, ...move })
    state = applyMove(board, state, move)
  }
  return { start, moves, state }
}

describe('observe', () => {
  it('hides Mr X position and unrevealed log stations from detectives', () => {
    const { state } = playRandom(5, 40)
    expect(state.winner).toBeNull()
    const view = observe(state, 'detectives')
    expect(view.players[0].position).toBeNull()
    view.mrXLog.forEach((e, i) => {
      if (e.revealed) expect(e.position).toBe(state.mrXLog[i].position)
      else expect(e.position).toBeNull()
      expect(e.ticket).toBe(state.mrXLog[i].ticket)
    })
    expect(view.players.slice(1)).toEqual(state.players.slice(1))
  })

  it('shows everything to Mr X and after the game ends, and never mutates', () => {
    const { state } = playRandom(5, 40)
    const copy = structuredClone(state)
    expect(observe(state, 'mrX')).toEqual(state)
    observe(state, 'detectives')
    expect(state).toEqual(copy)
    expect(observe({ ...state, winner: 'mrX' }, 'detectives')).toEqual({ ...state, winner: 'mrX' })
  })

  it('detective views still give the same legal moves on detective turns', () => {
    let { state } = playRandom(9, 1)
    expect(state.turn).toBeGreaterThan(0)
    expect(legalMoves(board, observe(state, 'detectives'))).toEqual(legalMoves(board, state))
  })

  it('lastSeen returns the latest revealed station', () => {
    const s = { mrXLog: [{ revealed: false, position: 1 }, { revealed: true, position: 7 }, { revealed: false, position: 9 }] }
    expect(lastSeen(s)).toEqual({ position: 7, round: 2 })
    expect(lastSeen({ mrXLog: [] })).toBeNull()
  })
})

describe('replay', () => {
  it('rebuilds the final state from a record', () => {
    const { start, moves, state } = playRandom(11, 200)
    expect(replay(board, { start, moves })).toEqual(state)
  })

  it('rejects a move by the wrong player', () => {
    const { start, moves } = playRandom(11, 3)
    expect(() => replay(board, { start, moves: [{ ...moves[0], player: 2 }] })).toThrow()
  })
})
