# CLAUDE.md

## Project goal

slyAIengine is a playable implementation of the board game **Scotland Yard**. It will later be used to train a **GNN-based AI**. Right now the work is on making the browser UI a fully playable game. Because of the AI goal, keep the game rules separate from the rendering code (see "Architecture direction").

## Repository layout

```
/                 LICENSE, .gitignore, this file
UI/               Vite + React 19 frontend (plain JS/JSX, no TypeScript)
  src/main.jsx    React entry point (StrictMode)
  src/App.jsx     Game screen: SVG board + tokens, useReducer around the engine, hot-seat flow
  src/components/ Tokens.jsx (detective hats, Mr X token, last-seen ring), SidePanel.jsx, Overlay.jsx
  src/ui.js       Shared UI constants (player colours/names); kept out of .jsx for react-refresh lint
  src/routing.js  Render-only edge layout (bus/UG lines routed along taxi streets) + routing.test.js
  src/OGmap.jsx   Board data: `nodePositions` and `adjacency` for the 199-station map
  src/game/       Pure rules engine (no React) + Vitest tests (game.test.js)
  src/App.css     Board/legend styles
  src/index.css   Global styles
```

## Commands

Run all commands from `UI/`:

```bash
npm install
npm run dev       # Vite dev server
npm run build     # production build -> UI/dist
npm run lint      # ESLint (flat config in eslint.config.js)
npm run preview   # serve the built bundle
npm test          # Vitest (engine tests in src/game/game.test.js)
```

## Board data format (`UI/src/OGmap.jsx`)

- `nodePositions: { [id]: { x, y } }`: SVG coordinates for stations 1–199.
- `adjacency: { [id]: [[neighborId, edgeType], ...] }`. Edges are listed in both directions, and `buildEdges` in `App.jsx` dedupes them into undirected edges.
- **Edge type codes** (defined once in `src/game/config.js` as `EDGE_TYPE_MODES`):

  | code | modes                  |
  |------|------------------------|
  | 1    | taxi                   |
  | 2    | bus                    |
  | 3    | taxi + bus             |
  | 4    | underground            |
  | 5    | ferry                  |
  | 6    | bus + underground      |

- One pair of stations can be connected by several transport modes. Code that asks "which tickets can move A→B" must expand the type code into its modes.
- Ferry edges can only be used with a black ticket (Mr X only).
- Station colouring comes from the union of modes on a node's edges. Ferry is ignored for the fill colour.

## Rendering notes (`UI/src/App.jsx`)

- Everything is a single `<svg>` whose `viewBox` is computed from `nodePositions`.
- **Edges** are drawn from *segments* built by `buildRenderSegments` (`src/routing.js`). Each segment is `{ a, b, modes }`, and its modes are drawn as parallel offset lines (`PARALLEL_GAP`).
  - Drawing order is underground → bus → ferry → taxi, widest first. Underground (red) and ferry (blue) are dashed with no casing. Taxi and bus are solid, with a darker casing underneath.
  - Parallel lines are spaced 8 units apart (`PARALLEL_GAP`).
  - **Routed mode** (on by default, toggled in the side panel): each bus/underground link is redrawn along the shortest taxi path between its ends. "Shortest" is measured by drawn Euclidean length, using Dijkstra.
  - A route is split into station-to-station segments that are merged with the other modes on the same street.
  - A link whose best taxi path is longer than `maxDetour` (1.6) × the straight distance stays straight. Ferry links always stay straight.
  - Segments are oriented left-to-right, so a mode keeps the same side along a route.
  - Routing is rendering-only. The engine and station types always use the original `adjacency`.
- **Stations** have two styles, switched by the "Classic stations" toggle in the legend bar (`nodeStyle` state):
  - `rings` (default, `renderNode`): a white numbered disc inside one coloured ring per mode (inner → outer: taxi, bus, underground; ferry ignored).
  - `classic` (`renderClassicNode` + `stationKind`): the original half-disc colouring with an inner disc for underground, drawn in the same palette.
  - Highlight rings size themselves via `outerRadius(modes, style)`.
  - Ring geometry: `INNER_R` 10, `RING_W` 2.6. The outer radius must stay below half the closest station spacing (36.6, stations 111–112).
- **Highlights:** legal destinations pulse violet (deliberately not amber, which is the taxi colour). Hovering a target scales the station up.
- The board, both line layouts, node modes and viewBox are computed once at module scope.
- Game state is held by `useReducer` (`move` and `new` actions wrap `applyMove` and `newGame`). Purely UI state lives in `useState`: the pending ticket choice, the double-move toggle, god mode and the Mr X cover.
- Clicking a highlighted station moves there. If several tickets fit, the side panel shows a ticket picker.
- Detectives are drawn as coloured hats at each station's top-right corner.
- Mr X's token (top-left) is shown only in god mode, on his own unlocked turn, or at game end. Otherwise a dashed ring marks his last revealed station.
- Hot-seat flow: before each Mr X turn a full-screen cover hides the board until he clicks through. God mode skips the cover.

## Game engine (`UI/src/game/`)

Import everything from `src/game/index.js`.

- `config.js`: ticket counts, reveal rounds (3, 8, 13, 18, 24), 24 rounds, start cards, edge codes.
- `board.js`: `buildBoard(adjacency)` returns `{ id: Map<neighbor, Set<mode>> }` (made symmetric, duplicates merged).
- `state.js`: `newGame({ seed, numDetectives, positions })`. The state is a plain, JSON-serialisable object:
  - `players[0]` is Mr X and the rest are detectives.
  - `turn` is the index of the player to move.
  - `mrXLog` has one entry per Mr X move: `{ ticket, position, revealed }`.
  - Other fields: `doublePending`, `winner`.
  - The current round is `mrXLog.length`.
- `rules.js`: `legalMoves(board, state)` returns `[{ to, ticket, double? }]`. `applyMove(board, state, move)` returns a new state and throws on illegal moves.
- Rules implemented:
  - Detectives can't share stations. Mr X can't move onto a detective.
  - Ferry needs a black ticket.
  - Detectives' used tickets go to Mr X.
  - A double move is a move with `double: true`, followed by a second move in the same turn. It is only offered when a second move exists and at least 2 rounds remain.
  - Stuck detectives are skipped.
  - Detectives win by capture or by trapping Mr X. Mr X wins after round 24 or when every detective is stuck.
- `rng.js`: seeded mulberry32. Code that needs randomness takes a seed so games can be reproduced.

## Architecture direction

- **UI** only renders the state and dispatches moves. Keep game rules out of components.
- **Players are interchangeable**: human, random bot and later the GNN agent all use the same `chooseMove(observation, legalMoves)` interface.
- **Observations** for Mr X and for detectives differ (hidden information). The engine must be able to produce each side's view, plus a full game log for training data export.

## Conventions

- Plain JavaScript with ES modules. Match the existing style: 2-space indent, no semicolons, single quotes.
- Station IDs are numbers. Object keys from `Object.entries` are strings, so convert them with `Number()`.
- Don't hand-edit `OGmap.jsx` except to fix map data. It is the source of truth for the board.
