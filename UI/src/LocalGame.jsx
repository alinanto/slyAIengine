import { useReducer, useState } from 'react'
import { TOTAL_ROUNDS, newGame, legalMoves, applyMove, currentRound } from './game/index.js'
import Board from './components/Board.jsx'
import SidePanel from './components/SidePanel.jsx'
import { Overlay } from './components/Overlay.jsx'
import { BOARD, groupTargets, gameOverText } from './play.js'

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

// Hot-seat game on one device. Before each Mr X turn a cover hides the board.
export default function LocalGame({ onHome }) {
  const [{ seed, game }, dispatch] = useReducer(gameReducer, undefined, () => initGame(randomSeed()))
  const [godMode, setGodMode] = useState(false)
  const [doubleOn, setDoubleOn] = useState(false)
  const [pending, setPending] = useState(null)        // { to, tickets } awaiting ticket choice
  const [mrXAck, setMrXAck] = useState(null)          // mrXTurnKey Mr X has unlocked
  const [hideGameOver, setHideGameOver] = useState(false)

  const isMrXTurn = !game.winner && game.turn === 0
  const coverMrX = isMrXTurn && !godMode && mrXAck !== mrXTurnKey(game)

  const allMoves = legalMoves(BOARD, game)
  const canDouble = isMrXTurn && allMoves.some(m => m.double)
  const useDouble = canDouble && doubleOn
  const targets = groupTargets(allMoves, useDouble)
  const mrXVisible = godMode || !!game.winner || (isMrXTurn && !coverMrX)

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

  return (
    <div className="app">
      <Board
        game={game} targets={targets} pending={pending} onStationClick={onStationClick}
        showTargets={!coverMrX && !game.winner} mrXVisible={mrXVisible}
        legendExtra={(
          <label className="toggle">
            <input type="checkbox" checked={godMode} onChange={() => setGodMode(g => !g)} />
            God mode (show Mr X)
          </label>
        )}
        legendNote={`seed ${seed}`}
      />

      <SidePanel
        game={game}
        round={currentRound(game)}
        showAllLog={godMode}
        actions={<>
          <button onClick={startNewGame}>New game</button>
          <button className="link" onClick={onHome}>Home</button>
        </>}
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
