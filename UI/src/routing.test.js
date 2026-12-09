import { describe, it, expect } from 'vitest'
import { buildRenderSegments, modeLinks } from './routing.js'
import { adjacency, nodePositions } from './OGmap.jsx'

const segKey = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`
const byKey = (segs) => new Map(segs.map(s => [segKey(s.a, s.b), s]))

describe('render segments', () => {
  it('unrouted: one segment per connected station pair, modes unchanged', () => {
    const segs = byKey(buildRenderSegments(adjacency, nodePositions, { routed: false }))
    for (const { a, b, mode } of modeLinks(adjacency)) {
      expect(segs.get(segKey(a, b))?.modes).toContain(mode)
    }
    expect(segs.get(segKey(79, 93)).modes).toEqual(['underground'])
  })

  it('routed: underground 79-93 follows 78, 77, 95, 94', () => {
    const segs = byKey(buildRenderSegments(adjacency, nodePositions))
    expect(segs.has(segKey(79, 93))).toBe(false)
    for (const [a, b] of [[79, 78], [78, 77], [77, 95], [95, 94], [94, 93]]) {
      expect(segs.get(segKey(a, b))?.modes, `${a}-${b}`).toContain('underground')
    }
  })

  it('routed: every segment is a taxi street, a ferry, or a straight fallback link', () => {
    const links = modeLinks(adjacency)
    const direct = new Set(links.map(l => `${segKey(l.a, l.b)}-${l.mode}`))
    for (const s of buildRenderSegments(adjacency, nodePositions)) {
      const key = segKey(s.a, s.b)
      const isTaxi = direct.has(`${key}-taxi`)
      for (const m of s.modes) {
        if (m === 'taxi' || m === 'ferry') expect(direct.has(`${key}-${m}`)).toBe(true)
        else expect(isTaxi || direct.has(`${key}-${m}`), `${key} ${m}`).toBe(true)
      }
    }
  })

  it('ferry links stay straight and segments are oriented left-to-right', () => {
    const segs = buildRenderSegments(adjacency, nodePositions)
    const ferry = modeLinks(adjacency).filter(l => l.mode === 'ferry')
    const keyed = byKey(segs)
    for (const { a, b } of ferry) expect(keyed.get(segKey(a, b)).modes).toContain('ferry')
    for (const s of segs) expect(nodePositions[s.a].x <= nodePositions[s.b].x).toBe(true)
  })

  it('detour cap: no cap routes everything along taxi streets, default cap leaves some straight', () => {
    const taxi = new Set(modeLinks(adjacency).filter(l => l.mode === 'taxi').map(l => segKey(l.a, l.b)))
    const offStreet = (opts) => buildRenderSegments(adjacency, nodePositions, opts)
      .filter(s => !taxi.has(segKey(s.a, s.b)) && !s.modes.includes('ferry')).length
    expect(offStreet({ maxDetour: Infinity })).toBe(0)
    const fallback = offStreet({})
    expect(fallback).toBeGreaterThan(0)
    expect(fallback).toBeLessThan(offStreet({ routed: false }))
  })
})
