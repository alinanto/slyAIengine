# CLAUDE.md

## Project goal

slyAIengine is a playable implementation of the board game **Scotland Yard**. It will later be used to train a **GNN-based AI**. Right now the work is on making the browser UI a fully playable game. Because of the AI goal, keep the game rules separate from the rendering code (see "Architecture direction").

## Repository layout

```
/                 LICENSE, .gitignore, this file
deploy/           Apache snippet, systemd unit and deploy.sh for the online server
UI/               Vite + React 19 frontend (plain JS/JSX, no TypeScript) + Node game server
  src/main.jsx    React entry point (StrictMode)
  src/App.jsx     Screen router from the query string: home, ?local, ?game=CODE[&t=TOKEN]
  src/Home.jsx    Start screen: create/join online game, saved games, local game
  src/LocalGame.jsx  Hot-seat game: useReducer around the engine, Mr X cover, god mode
  src/online/     OnlineGame.jsx (join screen, live room over WebSocket), Lobby.jsx
  src/components/ Board.jsx (SVG board + legend bar), Tokens.jsx, StarField.jsx, SidePanel.jsx, Overlay.jsx
  src/play.js     Shared non-component helpers: BOARD, groupTargets, gameOverText
  src/net.js      API client, WebSocket URL, seat tokens in localStorage
  src/ui.js       Shared UI constants (player colours/names); kept out of .jsx for react-refresh lint
  src/routing.js  Render-only edge layout (bus/UG lines routed along taxi streets) + routing.test.js
  src/OGmap.js    Board data: `nodePositions` and `adjacency` for the 199-station map
  src/game/       Pure rules engine (no React), shared by browser and server + Vitest tests
  server/         Node online server: index.js (HTTP + ws), games.js (rooms/seats/views), store.js (SQLite)
  src/App.css     Board/legend/lobby styles
  src/index.css   Global styles
```

## Commands

Run all commands from `UI/`:

```bash
npm install
npm run dev       # Vite dev server (proxies /api, incl. WebSocket, to 127.0.0.1:8787)
npm run server    # online game server (PORT 8787, DB_PATH server/data/games.sqlite); Node >= 22.13
npm run build     # production build -> UI/dist
npm run lint      # ESLint (flat config in eslint.config.js)
npm run preview   # serve the built bundle
npm test          # Vitest (engine tests in src/game/, server tests in server/)
BASE_PATH=/scotland-yard/ npm run build   # build for a sub-URL
```

## Board data format (`UI/src/OGmap.js`)

- `nodePositions: { [id]: { x, y } }`: SVG coordinates for stations 1–199.
- `adjacency: { [id]: [[neighborId, edgeType], ...] }`. Edges are listed in both directions, and `buildRenderSegments` in `routing.js` dedupes them into undirected edges.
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

## Rendering notes (`UI/src/components/Board.jsx`)

- The board is a single `<svg>` whose `viewBox` is computed from `nodePositions`. It sits in `.graph-wrap` (deep-space gradient) on top of `StarField`, a separate full-size svg of seeded stars (percent coordinates, about a third twinkle via CSS).
- The bottom legend bar holds the display toggles (Classic stations, Route bus & UG along streets; their state lives in `Board`). Screens add more through `legendExtra` (the local game adds God mode).
- `Board` takes the game state or a detective observation (Mr X `position` null), a `targets` Map and click handler; it never applies rules itself.
- **Edges** are drawn from *segments* built by `buildRenderSegments` (`src/routing.js`). Each segment is `{ a, b, modes }`, and its modes are drawn as parallel offset lines (`PARALLEL_GAP`).
  - Drawing order is underground → bus → ferry → taxi, widest first. Underground (red) and ferry (blue) are dashed with no casing. Taxi and bus are solid, with a darker casing underneath.
  - Parallel lines are spaced 8 units apart (`PARALLEL_GAP`).
  - **Routed mode** (on by default, toggled in the bottom bar): each bus/underground link is redrawn along the shortest taxi path between its ends. "Shortest" is measured by drawn Euclidean length, using Dijkstra.
  - A route is split into station-to-station segments that are merged with the other modes on the same street.
  - A link whose best taxi path is longer than `maxDetour` (1.6) × the straight distance stays straight. Ferry links always stay straight.
  - Segments are oriented left-to-right, so a mode keeps the same side along a route.
  - Routing is rendering-only. The engine and station types always use the original `adjacency`.
- **Stations** have two styles, switched by the "Classic stations" toggle in the legend bar (`nodeStyle` state):
  - `classic` (default, `renderClassicNode` + `stationKind`): the original half-disc colouring with an inner disc (0.7 × `NODE_R`) for underground, drawn in the same palette. Numbers are white with a dark halo (`.classic-label`).
  - `rings` (`renderNode`): a white numbered disc inside one coloured ring per mode (inner → outer: taxi, bus, underground; ferry ignored).
  - Highlight rings size themselves via `outerRadius(modes, style)`.
  - Ring geometry: `INNER_R` 10, `RING_W` 2.6. The outer radius must stay below half the closest station spacing (36.6, stations 111–112).
- **Highlights:** legal destinations pulse violet with a glow, `TARGET_PAD` (8) beyond the station radius (deliberately not amber, which is the taxi colour). Hovering a target scales the station up.
- The board, both line layouts, node modes and viewBox are computed once at module scope.
- Local game (`LocalGame.jsx`): state is held by `useReducer` (`move` and `new` actions wrap `applyMove` and `newGame`). Purely UI state lives in `useState`: the pending ticket choice, the double-move toggle, god mode and the Mr X cover.
- Clicking a highlighted station moves there. If several tickets fit, the side panel shows a ticket picker.
- Detectives are drawn as coloured hats at each station's top-right corner.
- Mr X's token (top-left) is shown only when his position is known to the viewer: local god mode, his own unlocked turn, the online Mr X player, or game end. Otherwise a dashed ring marks his last revealed station.
- Hot-seat flow: before each Mr X turn a full-screen cover hides the board until he clicks through. God mode skips the cover.

## Online play (`UI/server/`, `UI/src/online/`)

- The server is authoritative: it stores each game, checks every move with `applyMove`, and pushes per-player views. Clients never get the full state unless they play Mr X or the game is over.
- Lobby: 2–6 players (`MIN_PLAYERS`/`MAX_PLAYERS` in `src/game/seats.js`). Each player picks Mr X (exactly one) or detectives; the host starts once `lobbyProblem(members)` is null. There are always 5 detectives, spread round-robin over the detective players (`assignControllers`). `game.controllers[playerIndex]` is the member id that moves that player.
- API (`server/index.js` header comment): create, join, view, role, kick, start, move, record, plus `WS /api/ws?code&token` which sends `{ type: 'view', view }` on connect and after every change. Auth is a per-seat random token in the `X-Player-Token` header.
- `viewFor(game, member)` builds the view: `observe(state, side)`, `legalMoves` only for the member whose turn it is, and the seed only for Mr X (the seed would reveal his start station). Member tokens never leave the server except to their owner.
- Storage: one SQLite row per game holding the JSON document (`node:sqlite`, no native deps). Tests use `memoryStore()`.
- Clients keep `{ code: { token, name } }` in localStorage. `?game=CODE&t=TOKEN` is a personal link that restores a seat on another device.
- Deploy: static `dist/` via Apache `Alias`, `/scotland-yard/api/` proxied to the Node service (see `deploy/`).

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
- `observation.js`: `observe(state, 'mrX' | 'detectives')` (detectives get Mr X's position and unrevealed log stations as null; everyone sees all once the game is over), `lastSeen(state)`, and `replay(board, { start, moves })` for game records (`moves` are `{ player, to, ticket, double? }`).
- `seats.js`: online lobby rules (`lobbyProblem`, `assignControllers`).
- The engine is imported by the Node server too, so it must stay free of browser APIs and `.jsx` imports.

## Architecture direction

- **UI** only renders the state and dispatches moves. Keep game rules out of components.
- **Players are interchangeable**: human, random bot and later the GNN agent all use the same `chooseMove(observation, legalMoves)` interface.
- **Observations** for Mr X and for detectives differ (hidden information). `observe` produces each side's view, and finished online games export a full record (`GET /api/games/:code/record`) for training data.

## Conventions

- Plain JavaScript with ES modules. Match the existing style: 2-space indent, no semicolons, single quotes.
- Station IDs are numbers. Object keys from `Object.entries` are strings, so convert them with `Number()`.
- Don't hand-edit `OGmap.js` except to fix map data. It is the source of truth for the board.
