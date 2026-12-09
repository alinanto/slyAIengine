import { useEffect, useState } from 'react'
import StarField from './components/StarField.jsx'
import { api, sessions, savedName } from './net.js'

// Short status of a saved online game for the "Your games" list.
function describe(view) {
  if (view.status === 'lobby') return `Lobby · ${view.members.length} player${view.members.length === 1 ? '' : 's'}`
  if (view.status === 'finished') return view.state.winner === 'mrX' ? 'Finished · Mr X won' : 'Finished · Detectives won'
  return view.legalMoves.length > 0 ? 'Your turn!' : `Round ${view.state.mrXLog.length} · waiting`
}

export default function Home({ onLocal, onOpenGame }) {
  const [name, setName] = useState(savedName.get)
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(sessions.all)
  const [statuses, setStatuses] = useState({})

  useEffect(() => {
    for (const s of sessions.all()) {
      api.view(s.code, s.token)
        .then(v => setStatuses(st => ({ ...st, [s.code]: { text: describe(v), mine: v.legalMoves.length > 0 } })))
        .catch(e => setStatuses(st => ({ ...st, [s.code]: { text: e.status === 0 ? 'Server unreachable' : 'Unavailable' } })))
    }
  }, [])

  async function run(fn) {
    setError(null)
    if (!name.trim()) return setError('Enter your name first')
    setBusy(true)
    try {
      savedName.set(name.trim())
      const res = await fn(name.trim())
      sessions.save(res.code, res.token, res.view.me.name)
      onOpenGame(res.code)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  function forget(c) {
    sessions.remove(c)
    setSaved(sessions.all())
  }

  return (
    <div className="home">
      <StarField />
      <div className="home-card">
        <h1>Scotland Yard</h1>

        <section>
          <h3>Play online</h3>
          <label className="field">
            Your name
            <input value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="e.g. Sherlock" />
          </label>
          <button className="primary" disabled={busy} onClick={() => run(api.create)}>Create a new game</button>
          <div className="join-row">
            <input
              value={code} maxLength={5} placeholder="CODE" className="code-input"
              onChange={e => setCode(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === 'Enter' && code && run(n => api.join(code, n))}
            />
            <button disabled={busy || code.length < 5} onClick={() => run(n => api.join(code, n))}>Join game</button>
          </div>
          {error && <div className="error">{error}</div>}
        </section>

        {saved.length > 0 && (
          <section>
            <h3>Your games</h3>
            <ul className="saved-games">
              {saved.map(s => (
                <li key={s.code}>
                  <button className="link code" onClick={() => onOpenGame(s.code)}>{s.code}</button>
                  <span className="muted">{s.name}</span>
                  <span className={statuses[s.code]?.mine ? 'your-turn' : 'muted'}>{statuses[s.code]?.text ?? '…'}</span>
                  <button className="link" onClick={() => forget(s.code)} title="Remove from this list">✕</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3>Play on this device</h3>
          <p className="muted">Hot-seat game: everyone shares one screen, and Mr X's moves are hidden behind a cover.</p>
          <button onClick={onLocal}>Start a local game</button>
        </section>
      </div>
    </div>
  )
}
