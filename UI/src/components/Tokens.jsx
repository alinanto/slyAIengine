// SVG tokens drawn on top of stations.

// Token scale relative to the base drawings below.
const TOKEN_SCALE = 1.3

// Detective fedora, drawn centred on (x, y). ~18 units wide before scaling.
export function DetectiveHat({ x, y, color, label, active }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${TOKEN_SCALE})`} className={active ? 'hat hat-active' : 'hat'}>
      <title>{label}</title>
      {/* brim */}
      <ellipse cx={0} cy={3.5} rx={9.5} ry={2.8} fill={color} stroke="#111" strokeWidth={0.9} />
      {/* crown with a centre dent */}
      <path
        d="M -5.5 3.5 C -5.8 -1 -5.5 -5.5 -2.5 -6 L 0 -4.3 L 2.5 -6 C 5.5 -5.5 5.8 -1 5.5 3.5 Z"
        fill={color} stroke="#111" strokeWidth={0.9} strokeLinejoin="round"
      />
      {/* hat band */}
      <path d="M -5.6 0.6 L 5.6 0.6 L 5.55 2.6 L -5.55 2.6 Z" fill="#111" />
    </g>
  )
}

// Mr X's actual location (shown in god mode, on his own turn, or at game end).
export function MrXToken({ x, y }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${TOKEN_SCALE})`} className="mrx-token">
      <title>Mr X</title>
      <circle r={7.5} fill="#111" stroke="#fff" strokeWidth={1.2} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight="800" fill="#fff">X</text>
    </g>
  )
}

// Dashed ring marking Mr X's last revealed station.
export function LastSeenMarker({ x, y, r, round }) {
  return (
    <g className="mrx-last-seen">
      <title>{`Mr X last seen here (round ${round})`}</title>
      <circle cx={x} cy={y} r={r + 6} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="4 3" />
    </g>
  )
}
