// Helpers shared by the local (hot-seat) and online game screens.
import { adjacency } from './OGmap.js'
import { buildBoard, TOTAL_ROUNDS } from './game/index.js'
import { playerName } from './ui.js'

export const BOARD = buildBoard(adjacency)

// Groups legal moves by destination: Map<station, ticket[]>. Only single or
// only double moves, depending on whether the double-move card is selected.
export function groupTargets(moves, useDouble) {
  const targets = new Map()
  for (const m of moves) {
    if (!!m.double !== useDouble) continue
    if (!targets.has(m.to)) targets.set(m.to, [])
    targets.get(m.to).push(m.ticket)
  }
  return targets
}

// One-line explanation of a finished game (needs the full state).
export function gameOverText(game, label = playerName) {
  const mrX = game.players[0]
  if (game.winner === 'detectives') {
    const catcher = game.players.findIndex((p, i) => i > 0 && p.position === mrX.position)
    return catcher > 0
      ? `${label(catcher)} caught Mr X at station ${mrX.position}.`
      : `Mr X is trapped at station ${mrX.position} with no legal move.`
  }
  return game.mrXLog.length >= TOTAL_ROUNDS
    ? `Mr X survived all ${TOTAL_ROUNDS} rounds. He was at station ${mrX.position}.`
    : `No detective can move any more. Mr X was at station ${mrX.position}.`
}
