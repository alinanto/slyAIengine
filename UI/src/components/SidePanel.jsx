import { REVEAL_ROUNDS, TOTAL_ROUNDS } from '../game/index.js'
import { playerName, playerColor } from '../ui.js'

const TICKET_LABELS = { taxi: 'Taxi', bus: 'Bus', underground: 'Underground', black: 'Black', double: 'Double' }
const TICKET_CLASS = { taxi: 't-taxi', bus: 't-bus', underground: 't-ug', black: 't-black', double: 't-double' }

function TicketRow({ tickets, keys }) {
  return (
    <div className="ticket-row">
      {keys.map(k => (
        <span key={k} className={`ticket ${TICKET_CLASS[k]}`} title={TICKET_LABELS[k]}>
          {TICKET_LABELS[k][0]}<b>{tickets[k]}</b>
        </span>
      ))}
    </div>
  )
}

// Round info, whose turn it is (with the ticket picker), players and Mr X's log.
// `canAct`: false while waiting for another online player. `playerLabel(i)`
// names a player. `showAllLog` shows hidden log stations (god mode / Mr X).
export default function SidePanel({
  game, round, showAllLog, actions, children,
  canAct = true, waitingFor, playerLabel = playerName,
  canDouble, doubleOn, onToggleDouble,
  pending, onPickTicket, onCancelPick, noMoves,
}) {
  const current = game.turn
  const nextReveal = REVEAL_ROUNDS.find(r => r > round)

  return (
    <aside className="panel">
      <div className="panel-header">
        <h2>Scotland Yard</h2>
        <div className="round">Round {round} / {TOTAL_ROUNDS}{nextReveal && <span> · next reveal: {nextReveal}</span>}</div>
      </div>

      <div className="controls">{actions}</div>

      {!game.winner && (
        <div className="turn-box">
          <div className="turn">
            <span className="dot" style={{ background: playerColor(current) }} />
            {playerLabel(current)}{game.doublePending ? ' — second half of double move' : ''} to move
          </div>

          {!canAct && <div className="hint">Waiting for {waitingFor ?? playerLabel(current)}…</div>}

          {canAct && canDouble && (
            <label className="toggle">
              <input type="checkbox" checked={doubleOn} onChange={onToggleDouble} />
              Use double move with this move
            </label>
          )}

          {canAct && (pending ? (
            <div className="picker">
              <div>Travel to <b>{pending.to}</b> by:</div>
              <div className="picker-buttons">
                {pending.tickets.map(t => (
                  <button key={t} className={`ticket-btn ${TICKET_CLASS[t]}`} onClick={() => onPickTicket(t)}>
                    {TICKET_LABELS[t]}
                  </button>
                ))}
                <button className="link" onClick={onCancelPick}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="hint">
              {noMoves ? 'No legal moves.' : 'Click a highlighted station to move.'}
            </div>
          ))}
        </div>
      )}

      {children}

      <section>
        <h3>Players</h3>
        {game.players.map((p, i) => (
          <div key={i} className={`player ${i === current && !game.winner ? 'player-active' : ''}`}>
            <div className="player-name">
              <span className="dot" style={{ background: playerColor(i) }} />
              {playerLabel(i)}
              {p.position != null && (i > 0 || showAllLog) && <span className="pos">@ {p.position}</span>}
            </div>
            <TicketRow
              tickets={p.tickets}
              keys={i === 0 ? ['taxi', 'bus', 'underground', 'black', 'double'] : ['taxi', 'bus', 'underground']}
            />
          </div>
        ))}
      </section>

      <section>
        <h3>Mr X travel log</h3>
        <ol className="log">
          {Array.from({ length: TOTAL_ROUNDS }, (_, i) => {
            const entry = game.mrXLog[i]
            const reveal = REVEAL_ROUNDS.includes(i + 1)
            const showPos = entry?.position != null && (entry.revealed || showAllLog || game.winner)
            return (
              <li key={i} className={`${reveal ? 'reveal' : ''} ${entry ? '' : 'empty'}`}>
                <span className="log-round">{i + 1}</span>
                {entry && <span className={`ticket ${TICKET_CLASS[entry.ticket]}`}>{TICKET_LABELS[entry.ticket]}</span>}
                {showPos && <span className="log-pos">{entry.position}</span>}
              </li>
            )
          })}
        </ol>
      </section>
    </aside>
  )
}
