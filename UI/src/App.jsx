import { useState } from 'react'
import './App.css'

import {nodePositions, adjacency} from './OGmap.jsx'

{/*
const nodePositions = {
  1: { x: 200, y: 50 },
  2: { x: 300, y: 120 },
  3: { x: 220, y: 260 },
  4: { x: 420, y: 300 },
  5: { x: 120, y: 360 },
  6: { x: 500, y: 50 },
  7: { x: 600, y: 120 },
  8: { x: 620, y: 260 },
  9: { x: 720, y: 300 },
  10:{ x: 620, y: 360 }
}

const adjacency = {
  1: [[2, 2], [3, 4]],
  2: [[1, 2], [4, 2], [3, 3]],
  3: [[1, 4], [2, 3], [5, 4]],
  4: [[2, 2], [6,3]],
  5: [[3, 4], [10,5]],
  6: [[7, 1], [8, 4] , [4,3]],
  7: [[6, 1], [9, 2], [8, 3]],
  8: [[6, 4], [7, 3], [10, 4]],
  9: [[7, 2]],
  10:[[8, 4], [5,5]]
}
  */}

const MODE_STYLES = {
  taxi:        { label: 'Taxi',        stroke: '#e3b505', width: 2, dash: null  },
  bus:         { label: 'Bus',         stroke: '#2e9e5b', width: 3, dash: null  },
  underground: { label: 'Underground', stroke: '#d1495b', width: 4, dash: null  },
  ferry:       { label: 'Ferry',       stroke: '#5b5b5b', width: 2, dash: '7 6' },
}

const EDGE_TYPE_MODES = {
  1: ['taxi'],
  2: ['bus'],
  3: ['taxi', 'bus'],
  4: ['underground'],
  5: ['ferry'],
  6: ['bus', 'underground']
}

const YELLOW = '#e3b505', GREEN = '#2e9e5b', RED = '#d1495b'
const PARALLEL_GAP = 5
const NODE_R = 15

// Builds the edges as a list (start,end,type) from adjacency graph.
// so directed adjacency input becomes a undirected adjacency graph.
function buildEdges(adj) {
  const seen = new Set()
  const edges = []
  for (const [nodeStr, links] of Object.entries(adj)) {
    const a = Number(nodeStr)
    for (const [b, type] of links) {
      const key = `${Math.min(a, b)}-${Math.max(a, b)}-${type}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({ a, b, type })
    }
  }
  return edges
}

// Union of transport modes touching each node, derived from its edges.
function computeNodeModes(adj) {
  const nodeModes = {}
  const add = (id, mode) => {
    if (!nodeModes[id]) nodeModes[id] = new Set()
    nodeModes[id].add(mode)
  }
  for (const [nodeStr, links] of Object.entries(adj)) {
    const a = Number(nodeStr)
    for (const [b, type] of links) {
      for (const m of EDGE_TYPE_MODES[type] || []) { add(a, m); add(b, m) }
    }
  }
  return nodeModes
}

// Station category — ferry is deliberately ignored for fill.
function stationKind(modes) {
  let [left,mid,right] = [YELLOW,YELLOW,YELLOW]
  if (!modes) return [left,mid,right]
  if (!modes.has('taxi')) {
    if(modes.has('bus')) [right,mid,left]=[GREEN,GREEN,GREEN]
      else [right,mid,left] = [RED,RED,RED]
  }
  if (modes.has('bus')) right = GREEN
  if (modes.has('underground')) mid = RED
  return [left,mid,right]
}

function computeViewBox(positions, pad = 48) {
  const pts = Object.values(positions)
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  const minX = Math.min(...xs) - pad
  const minY = Math.min(...ys) - pad
  return `${minX} ${minY} ${Math.max(...xs) - minX + pad} ${Math.max(...ys) - minY + pad}`
}

// Filled half-disc path. side: 'left' | 'right'
function semicircle(cx, cy, r, side) {
  const sweep = side === 'right' ? 1 : 0
  return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweep} ${cx} ${cy + r} Z`
}

function renderEdge({ a, b, type }, positions, keyPrefix) {
  const pa = positions[a], pb = positions[b]
  const modes = EDGE_TYPE_MODES[type]
  if (!pa || !pb || !modes) return null
  const dx = pb.x - pa.x, dy = pb.y - pa.y
  const len = Math.hypot(dx, dy) || 1
  const px = -dy / len, py = dx / len
  return modes.map((mode, k) => {
    const s = MODE_STYLES[mode]
    const offset = (k - (modes.length - 1) / 2) * PARALLEL_GAP
    const ox = px * offset, oy = py * offset
    return (
      <line
        key={`${keyPrefix}-${mode}`}
        x1={pa.x + ox} y1={pa.y + oy}
        x2={pb.x + ox} y2={pb.y + oy}
        stroke={s.stroke} strokeWidth={s.width}
        strokeDasharray={s.dash ?? undefined} strokeLinecap="round"
      />
    )
  })
}

function renderNode(id, p, modes, selected, onClick) {
  const [left,mid,right] = stationKind(modes)
  return (
    <g key={id} onClick={onClick} style={{ cursor: 'pointer' }}>
      <>
       {left === right  && (
          <circle cx={p.x} cy={p.y} r={NODE_R} fill = {left} />
        )}
        {left !== right && (
          <>
            <path d={semicircle(p.x, p.y, NODE_R, 'left')}  fill={left} />
            <path d={semicircle(p.x, p.y, NODE_R, 'right')} fill={right} />
          </>
        )}
        {left !== mid && right !== mid && (
          <circle cx={p.x} cy={p.y} r={NODE_R * 0.6} fill={mid} />
        )}
      </>

      <circle
        cx={p.x} cy={p.y} r={NODE_R} fill="none"
        stroke={selected ? '#ff8a00' : '#222'} strokeWidth={selected ? 3 : 2}
      />
      <text
        x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central"
        fontSize={11} fontWeight="700" fill="#111"
        style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 2 }}
      >
        {id}
      </text>
    </g>
  )
}

export default function App() {
  const edges = buildEdges(adjacency)
  const nodeModes = computeNodeModes(adjacency)
  const viewBox = computeViewBox(nodePositions)
  const [selected, setSelected] = useState(null)

  return (
    <div className="board">
      <svg className="graph" viewBox={viewBox}>
        {edges.map((e, i) => renderEdge(e, nodePositions, i))}
        {Object.entries(nodePositions).map(([id, p]) =>
          renderNode(Number(id), p, nodeModes[Number(id)], selected === Number(id),
            () => setSelected(Number(id)))
        )}
      </svg>

      <div className="legend">
        {Object.entries(MODE_STYLES).map(([mode, s]) => (
          <div className="legend-row" key={mode}>
            <svg width="40" height="12">
              <line x1="2" y1="6" x2="38" y2="6"
                stroke={s.stroke} strokeWidth={s.width}
                strokeDasharray={s.dash ?? undefined} strokeLinecap="round" />
            </svg>
            <span>{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
