import {
  NUM_DETECTIVES, DETECTIVE_TICKETS, mrXTickets,
  MRX_START_POSITIONS, DETECTIVE_START_POSITIONS,
} from './config.js'
import { createRng, sampleDistinct } from './rng.js'

// Game state is a plain, JSON-serialisable object:
// {
//   players: [{ role: 'mrX' | 'detective', position, tickets }], // index 0 is Mr X
//   turn: index of the player to move,
//   mrXLog: [{ ticket, position, revealed }],  // one entry per Mr X move (= one round)
//   doublePending: true while Mr X owes the second half of a double move,
//   winner: null | 'mrX' | 'detectives',
// }
// The current round is mrXLog.length (completed Mr X moves). Mr X's next move
// is round mrXLog.length + 1.

export function newGame({ seed = Date.now(), numDetectives = NUM_DETECTIVES, positions } = {}) {
  let starts = positions
  if (!starts) {
    const rng = createRng(seed)
    const [mrX] = sampleDistinct(rng, MRX_START_POSITIONS, 1)
    const dets = sampleDistinct(rng, DETECTIVE_START_POSITIONS, numDetectives)
    starts = [mrX, ...dets]
  }
  if (new Set(starts).size !== starts.length) throw new Error('Start positions must be distinct')

  return {
    players: starts.map((position, i) => ({
      role: i === 0 ? 'mrX' : 'detective',
      position,
      tickets: i === 0 ? mrXTickets(starts.length - 1) : { ...DETECTIVE_TICKETS },
    })),
    turn: 0,
    mrXLog: [],
    doublePending: false,
    winner: null,
  }
}

export const currentRound = (state) => state.mrXLog.length
export const currentPlayer = (state) => state.players[state.turn]
