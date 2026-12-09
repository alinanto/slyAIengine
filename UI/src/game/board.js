import { EDGE_TYPE_MODES } from './config.js'

// Converts the OGmap adjacency ({ id: [[neighbor, typeCode], ...] }) into
// { id: Map<neighborId, Set<mode>> }. Edges are made symmetric and duplicate
// entries for the same pair are merged.
export function buildBoard(adjacency) {
  const board = {}
  const link = (a, b, mode) => {
    if (!board[a]) board[a] = new Map()
    if (!board[a].has(b)) board[a].set(b, new Set())
    board[a].get(b).add(mode)
  }
  for (const [nodeStr, links] of Object.entries(adjacency)) {
    const a = Number(nodeStr)
    if (!board[a]) board[a] = new Map()
    for (const [b, type] of links) {
      const modes = EDGE_TYPE_MODES[type]
      if (!modes) throw new Error(`Unknown edge type ${type} on ${a}-${b}`)
      for (const mode of modes) { link(a, b, mode); link(b, a, mode) }
    }
  }
  return board
}

// Neighbours of `node` as [neighborId, Set<mode>] pairs.
export function neighbors(board, node) {
  return board[node] ? [...board[node].entries()] : []
}
