import { newGame } from './state.js'
import { applyMove } from './rules.js'

// What one side may see of a game state.
// side: 'mrX' sees everything. 'detectives' do not see Mr X's position or the
// stations of his unrevealed moves (those become null). Once the game is over
// both sides see everything.
export function observe(state, side) {
  const view = structuredClone(state)
  if (side === 'mrX' || state.winner) return view
  if (side !== 'detectives') throw new Error(`Unknown side ${side}`)
  view.players[0].position = null
  view.mrXLog = view.mrXLog.map(e => (e.revealed ? e : { ...e, position: null }))
  return view
}

// Station where Mr X was last seen (and the round), or null.
export function lastSeen(state) {
  for (let i = state.mrXLog.length - 1; i >= 0; i--) {
    const e = state.mrXLog[i]
    if (e.revealed && e.position != null) return { position: e.position, round: i + 1 }
  }
  return null
}

// Full game record for training data / replays:
// { start, moves: [{ player, to, ticket, double? }] }. `replay` rebuilds the
// final state from it, checking every move against the rules.
export function replay(board, record) {
  let state = structuredClone(record.start)
  for (const { player, ...move } of record.moves) {
    if (player !== state.turn) throw new Error(`Move by player ${player} but turn is ${state.turn}`)
    state = applyMove(board, state, move)
  }
  return state
}

// Convenience: start a record from newGame options.
export const newRecord = (opts) => ({ start: newGame(opts), moves: [] })
