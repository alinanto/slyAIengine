// Static rules data for Scotland Yard. No logic here.

export const TICKETS = ['taxi', 'bus', 'underground', 'black']

// Edge type code (from OGmap.jsx adjacency) -> transport modes on that edge.
export const EDGE_TYPE_MODES = {
  1: ['taxi'],
  2: ['bus'],
  3: ['taxi', 'bus'],
  4: ['underground'],
  5: ['ferry'],
  6: ['bus', 'underground'],
}

export const NUM_DETECTIVES = 5
export const TOTAL_ROUNDS = 24
export const REVEAL_ROUNDS = [3, 8, 13, 18, 24]

export const DETECTIVE_TICKETS = { taxi: 10, bus: 8, underground: 4, black: 0, double: 0 }

// Black tickets = number of detectives in the standard game.
export const mrXTickets = (numDetectives = NUM_DETECTIVES) => (
  { taxi: 4, bus: 3, underground: 3, black: numDetectives, double: 2 }
)

// Standard start cards.
export const MRX_START_POSITIONS = [35, 45, 51, 71, 78, 104, 106, 127, 132, 146, 166, 170, 172]
export const DETECTIVE_START_POSITIONS = [
  13, 26, 29, 34, 50, 53, 91, 94, 103, 112, 117, 123, 138, 141, 155, 174, 197, 198,
]
