import { useState } from 'react'
import StarField from '../components/StarField.jsx'
import { MAX_PLAYERS, NUM_DETECTIVES, lobbyProblem, assignControllers } from '../game/index.js'
import { inviteLink } from '../net.js'

export function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false)
  return (
    <button onClick={() => navigator.clipboard?.writeText(text).then(() => {
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    })}>
      {done ? 'Copied!' : label}
    </button>
  )
}

const ROLE_LABEL = { mrX: 'Mr X', detective: 'Detectives', null: 'Not chosen' }

// Who would control which detective if the game started now.
function seatingPreview(members) {
  if (lobbyProblem(members)) return null
  const ctl = assignControllers(members, NUM_DETECTIVES)
  return members.filter(m => m.role === 'detective').map(m => ({
    name: m.name,
    seats: ctl.map((id, i) => (i > 0 && id === m.id ? i : null)).filter(Boolean),
  }))
}

export default function Lobby({ view, busy, error, onRole, onKick, onStart, onHome, footer }) {
  const { me, members, hostId, code } = view
  const isHost = me.id === hostId
  const mrXTaken = members.some(m => m.role === 'mrX' && m.id !== me.id)
  const problem = lobbyProblem(members)
  const preview = seatingPreview(members)

  return (
    <div className="home">
      <StarField />
      <div className="home-card lobby">
        <h1>Game <span className="code">{code}</span></h1>
        <div className="invite">
          <span className="muted">Invite friends with this link or the code:</span>
          <div className="join-row">
            <input readOnly value={inviteLink(code)} onFocus={e => e.target.select()} />
            <CopyButton text={inviteLink(code)} />
          </div>
        </div>

        <section>
          <h3>Players ({members.length}/{MAX_PLAYERS})</h3>
          <ul className="members">
            {members.map(m => (
              <li key={m.id}>
                <span className={`online-dot ${m.online ? 'on' : ''}`} title={m.online ? 'Online' : 'Offline'} />
                <b>{m.name}</b>
                {m.id === hostId && <span className="tag">host</span>}
                {m.id === me.id && <span className="tag">you</span>}
                <span className={`role role-${m.role ?? 'none'}`}>{ROLE_LABEL[m.role]}</span>
                {isHost && m.id !== me.id && (
                  <button className="link" disabled={busy} onClick={() => onKick(m.id)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3>Your side</h3>
          <div className="role-buttons">
            <button
              className={me.role === 'mrX' ? 'primary' : ''} disabled={busy || mrXTaken}
              onClick={() => onRole('mrX')} title={mrXTaken ? 'Someone else is Mr X' : ''}
            >
              Play Mr X
            </button>
            <button
              className={me.role === 'detective' ? 'primary' : ''} disabled={busy}
              onClick={() => onRole('detective')}
            >
              Play detectives
            </button>
          </div>
          <p className="muted">
            There are always {NUM_DETECTIVES} detectives. They are shared among the detective players.
          </p>
          {preview && (
            <ul className="preview">
              {preview.map(p => (
                <li key={p.name}>{p.name}: Detective{p.seats.length > 1 ? 's' : ''} {p.seats.join(', ')}</li>
              ))}
            </ul>
          )}
        </section>

        {error && <div className="error">{error}</div>}

        <div className="lobby-actions">
          <button className="link" onClick={onHome}>Home</button>
          {isHost
            ? <button className="primary" disabled={busy || !!problem} onClick={onStart}>Start game</button>
            : <span className="muted">Waiting for the host to start…</span>}
        </div>
        {isHost && problem && <p className="muted right">{problem}</p>}
        {footer}
      </div>
    </div>
  )
}
