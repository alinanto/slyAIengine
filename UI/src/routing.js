import { EDGE_TYPE_MODES } from './game/config.js'

// Rendering-only edge layout. The game engine never sees this.
//
// When `routed` is on, each bus/underground link is redrawn along the taxi
// network, like the lines on the original board: the shortest taxi path
// by drawn (Euclidean) length between its two ends. Routes are then split
// into station-to-station segments, and every segment records all modes that
// run along it, so a street carrying taxi + bus + underground is drawn once
// as parallel lines. Links whose best taxi path is a big detour
// (> maxDetour × straight distance) and ferry links stay straight.

const ROUTED_MODES = new Set(['bus', 'underground'])
// Fixed order for parallel offsets, so the same mode stays on the same side.
export const MODE_ORDER = ['underground', 'bus', 'taxi', 'ferry']

const dist = (positions, a, b) =>
  Math.hypot(positions[a].x - positions[b].x, positions[a].y - positions[b].y)

// Undirected (a, b, mode) links from the OGmap adjacency, deduplicated.
export function modeLinks(adjacency) {
  const seen = new Set()
  const links = []
  for (const [nodeStr, list] of Object.entries(adjacency)) {
    const a = Number(nodeStr)
    for (const [b, type] of list) {
      for (const mode of EDGE_TYPE_MODES[type] || []) {
        const key = `${Math.min(a, b)}-${Math.max(a, b)}-${mode}`
        if (seen.has(key)) continue
        seen.add(key)
        links.push({ a, b, mode })
      }
    }
  }
  return links
}

// Dijkstra on an adjacency Map<node, Set<node>> with Euclidean edge weights.
export function shortestPath(graph, positions, start, goal) {
  const best = new Map([[start, 0]])
  const prev = new Map()
  const done = new Set()
  for (;;) {
    let u = null, du = Infinity
    for (const [n, d] of best) if (!done.has(n) && d < du) { u = n; du = d }
    if (u === null) return null
    if (u === goal) break
    done.add(u)
    for (const v of graph.get(u) ?? []) {
      const nd = du + dist(positions, u, v)
      if (nd < (best.get(v) ?? Infinity)) { best.set(v, nd); prev.set(v, u) }
    }
  }
  const path = [goal]
  while (path[0] !== start) path.unshift(prev.get(path[0]))
  return path
}

const pathLength = (positions, path) =>
  path.slice(1).reduce((s, v, i) => s + dist(positions, path[i], v), 0)

// Returns [{ a, b, modes }] segments ready to draw. Each segment is oriented
// left-to-right (then top-to-bottom), so parallel offsets keep the same side
// along a route. `modes` is sorted by MODE_ORDER.
export function buildRenderSegments(adjacency, positions, { routed = true, maxDetour = 1.6 } = {}) {
  const links = modeLinks(adjacency)

  const taxi = new Map()
  for (const { a, b, mode } of links) {
    if (mode !== 'taxi') continue
    if (!taxi.has(a)) taxi.set(a, new Set())
    if (!taxi.has(b)) taxi.set(b, new Set())
    taxi.get(a).add(b)
    taxi.get(b).add(a)
  }

  const segments = new Map()
  const addSegment = (u, v, mode) => {
    const pu = positions[u], pv = positions[v]
    const flip = pu.x > pv.x || (pu.x === pv.x && pu.y > pv.y)
    const [a, b] = flip ? [v, u] : [u, v]
    const key = `${a}-${b}`
    if (!segments.has(key)) segments.set(key, { a, b, modes: new Set() })
    segments.get(key).modes.add(mode)
  }

  for (const { a, b, mode } of links) {
    if (!positions[a] || !positions[b]) continue
    let path = null
    if (routed && ROUTED_MODES.has(mode)) {
      path = shortestPath(taxi, positions, a, b)
      if (path && pathLength(positions, path) > maxDetour * dist(positions, a, b)) path = null
    }
    if (!path) path = [a, b]
    for (let i = 1; i < path.length; i++) addSegment(path[i - 1], path[i], mode)
  }

  return [...segments.values()].map(s => ({
    a: s.a, b: s.b,
    modes: MODE_ORDER.filter(m => s.modes.has(m)),
  }))
}
