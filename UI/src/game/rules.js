import { REVEAL_ROUNDS, TOTAL_ROUNDS } from './config.js'
import { neighbors } from './board.js'

// A move is { to, ticket } plus `double: true` when Mr X plays a double-move
// card together with this move. In that case his next move (same turn) is the
// second half of the double move.

function detectivePositions(state, exceptIndex) {
  const set = new Set()
  state.players.forEach((p, i) => {
    if (i !== exceptIndex && p.role === 'detective') set.add(p.position)
  })
  return set
}

// Single-step moves for player `index` from `position` using `tickets`.
function stepMoves(board, state, index, position, tickets) {
  const player = state.players[index]
  const blocked = detectivePositions(state, index)
  const moves = []
  for (const [to, modes] of neighbors(board, position)) {
    if (blocked.has(to)) continue
    for (const mode of modes) {
      if (mode !== 'ferry' && tickets[mode] > 0) moves.push({ to, ticket: mode })
    }
    if (player.role === 'mrX' && tickets.black > 0) moves.push({ to, ticket: 'black' })
  }
  return moves
}

function canStartDouble(state) {
  const mrX = state.players[0]
  return !state.doublePending
    && mrX.tickets.double > 0
    && state.mrXLog.length + 2 <= TOTAL_ROUNDS
}

export function legalMovesFor(board, state, index) {
  const player = state.players[index]
  const moves = stepMoves(board, state, index, player.position, player.tickets)
  if (index !== 0 || !canStartDouble(state)) return moves

  // Offer a double move only if a second move is possible afterwards.
  const doubles = []
  for (const m of moves) {
    const after = { ...player.tickets, [m.ticket]: player.tickets[m.ticket] - 1 }
    if (stepMoves(board, state, 0, m.to, after).length > 0) doubles.push({ ...m, double: true })
  }
  return moves.concat(doubles)
}

export function legalMoves(board, state) {
  if (state.winner) return []
  return legalMovesFor(board, state, state.turn)
}

const sameMove = (a, b) => a.to === b.to && a.ticket === b.ticket && !!a.double === !!b.double

// Returns the next state. Throws on an illegal move. Does not mutate `state`.
export function applyMove(board, state, move) {
  if (state.winner) throw new Error('Game is over')
  if (!legalMoves(board, state).some(m => sameMove(m, move))) {
    throw new Error(`Illegal move ${JSON.stringify(move)} for player ${state.turn}`)
  }

  const next = structuredClone(state)
  const player = next.players[next.turn]
  player.tickets[move.ticket] -= 1
  player.position = move.to

  if (player.role === 'mrX') {
    const round = next.mrXLog.length + 1
    next.mrXLog.push({ ticket: move.ticket, position: move.to, revealed: REVEAL_ROUNDS.includes(round) })
    if (move.double) {
      player.tickets.double -= 1
      next.doublePending = true
      return checkMrXTrapped(board, next) // still Mr X's turn
    }
    next.doublePending = false
    return advanceToDetectives(board, next)
  }

  // Detective: used ticket goes to Mr X.
  next.players[0].tickets[move.ticket] += 1
  if (player.position === next.players[0].position) {
    next.winner = 'detectives'
    return next
  }
  return advanceFrom(board, next, next.turn + 1)
}

function advanceToDetectives(board, state) {
  const anyCanMove = state.players.some((p, i) =>
    p.role === 'detective' && legalMovesFor(board, state, i).length > 0)
  if (!anyCanMove) {
    state.winner = 'mrX'
    return state
  }
  return advanceFrom(board, state, 1)
}

// Finds the next detective (from index `from`) who can move, skipping stuck ones.
// If none is left this round, it is Mr X's turn again.
function advanceFrom(board, state, from) {
  for (let i = from; i < state.players.length; i++) {
    if (legalMovesFor(board, state, i).length > 0) {
      state.turn = i
      return state
    }
  }
  if (state.mrXLog.length >= TOTAL_ROUNDS) {
    state.winner = 'mrX'
    return state
  }
  state.turn = 0
  return checkMrXTrapped(board, state)
}

function checkMrXTrapped(board, state) {
  state.turn = 0
  if (legalMovesFor(board, state, 0).length === 0) state.winner = 'detectives'
  return state
}
