import { NUM_DETECTIVES } from './config.js'

// Online seating. Members are { id, role: 'mrX' | 'detective' | null }.
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6

// Why a lobby can't start yet, or null when it can.
export function lobbyProblem(members) {
  if (members.length < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players`
  if (members.some(m => !m.role)) return 'Everyone must pick a side first'
  if (!members.some(m => m.role === 'mrX')) return 'Someone must play Mr X'
  if (!members.some(m => m.role === 'detective')) return 'Someone must play a detective'
  return null
}

// Player index -> member id. Index 0 is Mr X; the detectives are spread
// round-robin over the detective members, so with fewer than 5 detective
// players some control several detectives.
export function assignControllers(members, numDetectives = NUM_DETECTIVES) {
  const mrX = members.find(m => m.role === 'mrX')
  const dets = members.filter(m => m.role === 'detective')
  return [mrX.id, ...Array.from({ length: numDetectives }, (_, i) => dets[i % dets.length].id)]
}
