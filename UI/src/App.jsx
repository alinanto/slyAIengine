import { useReducer, useState } from 'react'
import './App.css'

import { nodePositions, adjacency } from './OGmap.jsx'
import {
  EDGE_TYPE_MODES, TOTAL_ROUNDS,
  buildBoard, newGame, legalMoves, applyMove, currentRound,
} from './game/index.js'
import { buildRenderSegments } from './routing.js'
import { DetectiveHat, MrXToken, LastSeenMarker } from './components/Tokens.jsx'
import SidePanel from './components/SidePanel.jsx'
import { Overlay } from './components/Overlay.jsx'
import { playerName, playerColor } from './ui.js'

// Line styles. Widest (underground) is drawn first so thinner lines stay visible on top.
// Solid lines get a darker casing underneath so they read on the light background;
// dashed lines (underground, ferry) have none so their gaps stay clean.
const MODE_STYLES = {
  taxi:        { label: 'Taxi',        stroke: '#f2b134', casing: '#a8761a', width: 2.5, dash: null  },
  bus:         { label: 'Bus',         stroke: '#2a9d8f', casing: '#1d6b62', width: 3.5, dash: null  },
  underground: { label: 'Underground', stroke: '#d64550', casing: null,      width: 4.5, dash: '10 6' },
  ferry:       { label: 'Ferry',       stroke: '#4a6fa5', casing: null,      width: 2.5, dash: '7 5' },
}
const DRAW_ORDER = ['underground', 'bus', 'ferry', 'taxi']
const CASING_EXTRA = 1.6
const PARALLEL_GAP = 8

// Stations: white disc with the number, wrapped in one ring per transport
// mode (inner→outer: taxi, bus, underground). Outer radius stays below half
// the closest station spacing (36.6) so rings never touch.
const STATION_RINGS = ['taxi', 'bus', 'underground']
const INNER_R = 10
const RING_W = 2.6
const NODE_R = 15 // nominal radius used for token placement
// Token offsets relative to a station centre.
const HAT_DX = NODE_R * 0.8, HAT_DY = -NODE_R * 0.95
const MRX_DX = -NODE_R * 0.8, MRX_DY = -NODE_R * 0.85

// Union of transport modes touching each node, from the original adjacency
// (so routed rendering never changes a station's type).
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

// Rings for a station, inner first. Ferry is ignored.
const stationRings = (modes) => STATION_RINGS.filter(m => modes?.has(m))
const outerRadius = (modes, style = 'rings') =>
  style === 'classic' ? NODE_R : INNER_R + RING_W * Math.max(1, stationRings(modes).length)

// Original half-disc station colouring (left/mid/right), using the new palette.
// Ferry is deliberately ignored for fill.
const YELLOW = MODE_STYLES.taxi.stroke, GREEN = MODE_STYLES.bus.stroke, RED = MODE_STYLES.underground.stroke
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

// Filled half-disc path. side: 'left' | 'right'
function semicircle(cx, cy, r, side) {
  const sweep = side === 'right' ? 1 : 0
  return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweep} ${cx} ${cy + r} Z`
}

function computeViewBox(positions, pad = 48) {
  const pts = Object.values(positions)
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  const minX = Math.min(...xs) - pad
  const minY = Math.min(...ys) - pad
  return `${minX} ${minY} ${Math.max(...xs) - minX + pad} ${Math.max(...ys) - minY + pad}`
}

// Expands segments into one line per mode, offset sideways so parallel modes sit next to each other.
function segmentLines(segments, positions) {
  const lines = []
  for (const { a, b, modes } of segments) {
    const pa = positions[a], pb = positions[b]
    const dx = pb.x - pa.x, dy = pb.y - pa.y
    const len = Math.hypot(dx, dy) || 1
    const px = -dy / len, py = dx / len
    modes.forEach((mode, k) => {
      const offset = (k - (modes.length - 1) / 2) * PARALLEL_GAP
      lines.push({
        key: `${a}-${b}-${mode}`, mode,
        x1: pa.x + px * offset, y1: pa.y + py * offset,
        x2: pb.x + px * offset, y2: pb.y + py * offset,
      })
    })
  }
  return lines
}

function EdgeLayer({ lines }) {
  const ordered = DRAW_ORDER.flatMap(mode => lines.filter(l => l.mode === mode))
  return (
    <g className="edges">
      {ordered.map(l => {
        const s = MODE_STYLES[l.mode]
        if (!s.casing) return null
        return (
          <line key={`c-${l.key}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
            stroke={s.casing} strokeWidth={s.width + CASING_EXTRA} strokeLinecap="round" />
        )
      })}
      {ordered.map(l => {
        const s = MODE_STYLES[l.mode]
        return (
          <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
            stroke={s.stroke} strokeWidth={s.width}
            strokeDasharray={s.dash ?? undefined} strokeLinecap="round" />
        )
      })}
    </g>
  )
}

function renderNode(id, p, modes, isTarget, isPending, onClick, style) {
  const classes = ['station', isTarget && 'station-target', isPending && 'station-pending']
    .filter(Boolean).join(' ')
  if (style === 'classic') return renderClassicNode(id, p, modes, classes, isPending, onClick)
  const rings = stationRings(modes)
  const outer = outerRadius(modes)
  return (
    <g key={id} onClick={onClick} className={classes}>
      <circle cx={p.x + 0.8} cy={p.y + 1.6} r={outer} className="station-shadow" />
      {/* rings, drawn outer → inner as filled discs */}
      {[...rings].reverse().map((mode, i) => (
        <circle key={mode} cx={p.x} cy={p.y}
          r={INNER_R + RING_W * (rings.length - i)} fill={MODE_STYLES[mode].stroke} />
      ))}
      <circle cx={p.x} cy={p.y} r={outer} fill="none" className="station-outline" />
      <circle cx={p.x} cy={p.y} r={INNER_R} fill="#fffdf7" className="station-core" />
      <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="station-label">
        {id}
      </text>
    </g>
  )
}

// Original station style: half discs + inner disc, number on the fill.
function renderClassicNode(id, p, modes, classes, isPending, onClick) {
  const [left,mid,right] = stationKind(modes)
  return (
    <g key={id} onClick={onClick} className={classes}>
      <circle cx={p.x + 0.8} cy={p.y + 1.6} r={NODE_R} className="station-shadow" />
      {left === right && (
        <circle cx={p.x} cy={p.y} r={NODE_R} fill={left} />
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
      <circle
        cx={p.x} cy={p.y} r={NODE_R} fill="none"
        stroke={isPending ? '#7c3aed' : '#222'} strokeWidth={isPending ? 3 : 2}
      />
      <text
        x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central"
        fontSize={11} fontWeight="700" fill="#111"
        style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 2, pointerEvents: 'none' }}
      >
        {id}
      </text>
    </g>
  )
}

// Static board data, computed once.
const BOARD = buildBoard(adjacency)
const NODE_MODES = computeNodeModes(adjacency)
const VIEW_BOX = computeViewBox(nodePositions)
const LINES = {
  straight: segmentLines(buildRenderSegments(adjacency, nodePositions, { routed: false }), nodePositions),
  routed: segmentLines(buildRenderSegments(adjacency, nodePositions, { routed: true }), nodePositions),
}

const initGame = (seed) => ({ seed, game: newGame({ seed }) })
const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

function gameReducer(state, action) {
  switch (action.type) {
    case 'move': return { ...state, game: applyMove(BOARD, state.game, action.move) }
    case 'new': return initGame(action.seed)
    default: return state
  }
}

// Index of completed Mr X turns; stays the same across both halves of a double move.
const mrXTurnKey = (game) => game.mrXLog.length - (game.doublePending ? 1 : 0)

function gameOverText(game) {
  const mrX = game.players[0]
  if (game.winner === 'detectives') {
    const catcher = game.players.findIndex((p, i) => i > 0 && p.position === mrX.position)
    return catcher > 0
      ? `${playerName(catcher)} caught Mr X at station ${mrX.position}.`
      : `Mr X is trapped at station ${mrX.position} with no legal move.`
  }
  return game.mrXLog.length >= TOTAL_ROUNDS
    ? `Mr X survived all ${TOTAL_ROUNDS} rounds. He was at station ${mrX.position}.`
    : `No detective can move any more. Mr X was at station ${mrX.position}.`
}

export default function App() {
  const [{ seed, game }, dispatch] = useReducer(gameReducer, undefined, () => initGame(randomSeed()))
  const [godMode, setGodMode] = useState(false)
  const [routed, setRouted] = useState(true)          // draw bus/UG along taxi streets
  const [nodeStyle, setNodeStyle] = useState('rings') // 'rings' | 'classic' (half discs)
  const [doubleOn, setDoubleOn] = useState(false)
  const [pending, setPending] = useState(null)        // { to, tickets } awaiting ticket choice
  const [mrXAck, setMrXAck] = useState(null)          // mrXTurnKey Mr X has unlocked
  const [hideGameOver, setHideGameOver] = useState(false)

  const isMrXTurn = !game.winner && game.turn === 0
  const coverMrX = isMrXTurn && !godMode && mrXAck !== mrXTurnKey(game)

  // Legal moves for the current player, grouped by destination.
  const allMoves = legalMoves(BOARD, game)
  const canDouble = isMrXTurn && allMoves.some(m => m.double)
  const useDouble = canDouble && doubleOn
  const targets = new Map()
  for (const m of allMoves) {
    if (!!m.double !== useDouble) continue
    if (!targets.has(m.to)) targets.set(m.to, [])
    targets.get(m.to).push(m.ticket)
  }

  const mrX = game.players[0]
  const mrXVisible = godMode || !!game.winner || (isMrXTurn && !coverMrX)
  const lastSeen = [...game.mrXLog].reverse().find(e => e.revealed)
  const lastSeenRound = lastSeen ? game.mrXLog.lastIndexOf(lastSeen) + 1 : null

  function move(to, ticket) {
    dispatch({ type: 'move', move: useDouble ? { to, ticket, double: true } : { to, ticket } })
    setPending(null)
    setDoubleOn(false)
  }

  function onStationClick(id) {
    if (coverMrX || !targets.has(id)) return
    const tickets = targets.get(id)
    if (tickets.length === 1) move(id, tickets[0])
    else setPending({ to: id, tickets })
  }

  function startNewGame() {
    dispatch({ type: 'new', seed: randomSeed() })
    setPending(null)
    setDoubleOn(false)
    setMrXAck(null)
    setHideGameOver(false)
  }

  const showTargets = !coverMrX && !game.winner
  const current = game.players[game.turn]

  return (
    <div className="app">
      <div className="board">
        <svg className="graph" viewBox={VIEW_BOX}>
          <EdgeLayer lines={routed ? LINES.routed : LINES.straight} />

          {showTargets && (game.turn !== 0 || mrXVisible) && (
            <circle
              className="current-ring"
              cx={nodePositions[current.position].x} cy={nodePositions[current.position].y}
              r={outerRadius(NODE_MODES[current.position], nodeStyle) + 5} stroke={playerColor(game.turn)}
            />
          )}
          {showTargets && [...targets.keys()].map(id => (
            <circle
              key={`t-${id}`} className="target-ring"
              cx={nodePositions[id].x} cy={nodePositions[id].y} r={outerRadius(NODE_MODES[id], nodeStyle) + 4}
            />
          ))}

          {Object.entries(nodePositions).map(([idStr, p]) => {
            const id = Number(idStr)
            return renderNode(id, p, NODE_MODES[id], showTargets && targets.has(id),
              pending?.to === id, () => onStationClick(id), nodeStyle)
          })}

          {!mrXVisible && lastSeen && (
            <LastSeenMarker
              x={nodePositions[lastSeen.position].x} y={nodePositions[lastSeen.position].y}
              r={outerRadius(NODE_MODES[lastSeen.position], nodeStyle)} round={lastSeenRound}
            />
          )}

          {game.players.slice(1).map((d, i) => {
            const p = nodePositions[d.position]
            return (
              <DetectiveHat
                key={`hat-${i}`} x={p.x + HAT_DX} y={p.y + HAT_DY}
                color={playerColor(i + 1)} label={`${playerName(i + 1)} @ ${d.position}`}
                active={!game.winner && game.turn === i + 1}
              />
            )
          })}

          {mrXVisible && (
            <MrXToken x={nodePositions[mrX.position].x + MRX_DX} y={nodePositions[mrX.position].y + MRX_DY} />
          )}
        </svg>

        <div className="legend">
          {Object.entries(MODE_STYLES).map(([mode, s]) => (
            <div className="legend-row" key={mode}>
              <svg width="40" height="12">
                {s.casing && (
                  <line x1="3" y1="6" x2="37" y2="6"
                    stroke={s.casing} strokeWidth={s.width + CASING_EXTRA} strokeLinecap="round" />
                )}
                <line x1="3" y1="6" x2="37" y2="6"
                  stroke={s.stroke} strokeWidth={s.width}
                  strokeDasharray={s.dash ?? undefined} strokeLinecap="round" />
              </svg>
              <span>{s.label}</span>
            </div>
          ))}
          <label className="toggle">
            <input
              type="checkbox" checked={nodeStyle === 'classic'}
              onChange={() => setNodeStyle(s => (s === 'classic' ? 'rings' : 'classic'))}
            />
            Classic stations (half discs)
          </label>
          <span className="seed">seed {seed}</span>
        </div>
      </div>

      <SidePanel
        game={game}
        round={currentRound(game)}
        godMode={godMode}
        onToggleGod={() => setGodMode(g => !g)}
        routed={routed}
        onToggleRouted={() => setRouted(r => !r)}
        onNewGame={startNewGame}
        canDouble={canDouble && !coverMrX}
        doubleOn={doubleOn}
        onToggleDouble={() => { setDoubleOn(d => !d); setPending(null) }}
        pending={pending}
        onPickTicket={(t) => move(pending.to, t)}
        onCancelPick={() => setPending(null)}
        noMoves={targets.size === 0}
      />

      {coverMrX && (
        <Overlay
          title="Mr X's turn"
          actionLabel="I'm Mr X — show my position"
          onAction={() => setMrXAck(mrXTurnKey(game))}
        >
          <p>Detectives, look away. Hand the device to Mr X.</p>
          <p className="muted">Round {currentRound(game) + 1} of {TOTAL_ROUNDS}</p>
        </Overlay>
      )}

      {game.winner && !hideGameOver && (
        <Overlay
          title={game.winner === 'mrX' ? 'Mr X wins!' : 'Detectives win!'}
          actionLabel="New game"
          onAction={startNewGame}
          secondaryLabel="View board"
          onSecondary={() => setHideGameOver(true)}
        >
          <p>{gameOverText(game)}</p>
        </Overlay>
      )}
    </div>
  )
}
