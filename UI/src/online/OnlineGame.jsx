import { useEffect, useState } from 'react'
import { currentRound } from '../game/index.js'
import Board from '../components/Board.jsx'
import SidePanel from '../components/SidePanel.jsx'
import StarField from '../components/StarField.jsx'
import { Overlay } from '../components/Overlay.jsx'
import { playerName } from '../ui.js'
import { groupTargets, gameOverText } from '../play.js'
import { api, socketUrl, seatLink, sessions, savedName } from '../net.js'
import Lobby, { CopyButton } from './Lobby.jsx'

// Views can arrive both from API responses and the socket; keep the newest.
const newer = (prev, v) => (!prev || v.updatedAt >= prev.updatedAt ? v : prev)

export default function OnlineGame({ code, onHome }) {
  const [session, setSession] = useState(() => sessions.get(code))
  if (!session) return <JoinScreen code={code} onJoined={() => setSession(sessions.get(code))} onHome={onHome} />
  return <Room code={code} token={session.token} onHome={onHome} />
}

function JoinScreen({ code, onJoined, onHome }) {
  const [name, setName] = useState(savedName.get)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function join() {
    setBusy(true)
    setError(null)
    try {
      savedName.set(name.trim())
      const res = await api.join(code, name)
      sessions.save(res.code, res.token, res.view.me.name)
      onJoined()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="home">
      <StarField />
      <div className="home-card">
        <h1>Join game <span className="code">{code}</span></h1>
        <label className="field">
          Your name
          <input value={name} maxLength={20} autoFocus onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && name.trim() && join()} />
        </label>
        {error && <div className="error">{error}</div>}
        <div className="lobby-actions">
          <button className="link" onClick={onHome}>Home</button>
          <button className="primary" disabled={busy || !name.trim()} onClick={join}>Join</button>
        </div>
      </div>
    </div>
  )
}

function Room({ code, token, onHome }) {
  const [view, setView] = useState(null)
  const [conn, setConn] = useState('connecting') // 'connecting' | 'online' | 'offline'
  const [fatal, setFatal] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  const [doubleOn, setDoubleOn] = useState(false)
  const [hideGameOver, setHideGameOver] = useState(false)

  // Load the view, then follow live updates over a WebSocket (reconnecting with backoff).
  useEffect(() => {
    let ws = null, timer = null, stopped = false, delay = 1000
    const accept = (v) => {
      setView(prev => newer(prev, v))
      if (!sessions.get(code)?.name) sessions.save(code, token, v.me.name)
    }
    const retry = () => {
      if (stopped) return
      setConn('offline')
      timer = setTimeout(start, delay)
      delay = Math.min(delay * 2, 15000)
    }
    function connect() {
      ws = new WebSocket(socketUrl(code, token))
      ws.onopen = () => { delay = 1000; setConn('online') }
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.type === 'view') accept(msg.view)
      }
      ws.onclose = (e) => {
        ws = null
        if (stopped) return
        if (e.code === 4003) setFatal('You were removed from this game.')
        else retry()
      }
    }
    function start() {
      api.view(code, token)
        .then(v => { if (!stopped) { accept(v); connect() } })
        .catch(e => {
          if (stopped) return
          if (e.status === 403 || e.status === 404) setFatal(e.message)
          else retry()
        })
    }
    start()
    return () => { stopped = true; clearTimeout(timer); ws?.close() }
  }, [code, token])

  const myTurn = !!view && view.legalMoves.length > 0
  useEffect(() => {
    document.title = myTurn ? '● Your turn — Scotland Yard' : 'Scotland Yard'
    return () => { document.title = 'Scotland Yard' }
  }, [myTurn])

  async function act(fn) {
    setError(null)
    setBusy(true)
    try {
      const v = await fn()
      setView(prev => newer(prev, v))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function forget() {
    sessions.remove(code)
    onHome()
  }

  if (fatal) {
    return (
      <Overlay title="Can't open this game" actionLabel="Home" onAction={onHome}
        secondaryLabel="Forget this game" onSecondary={forget}>
        <p>{fatal}</p>
      </Overlay>
    )
  }
  if (!view) {
    return (
      <div className="home">
        <StarField />
        <div className="home-card"><p>{conn === 'offline' ? 'Cannot reach the game server. Retrying…' : 'Loading game…'}</p></div>
      </div>
    )
  }

  const footer = (
    <div className="seat-link">
      <span className="muted">Your personal link (continue on another device):</span>
      <CopyButton text={seatLink(code, token)} label="Copy my link" />
    </div>
  )

  if (view.status === 'lobby') {
    return (
      <Lobby
        view={view} busy={busy} error={error} onHome={onHome} footer={footer}
        onRole={(role) => act(() => api.role(code, token, role))}
        onKick={(id) => act(() => api.kick(code, token, id))}
        onStart={() => act(() => api.start(code, token))}
      />
    )
  }

  const game = view.state
  const memberName = (id) => view.members.find(m => m.id === id)?.name ?? '?'
  const controller = (i) => view.controllers[i]
  const playerLabel = (i) => `${playerName(i)} (${controller(i) === view.me.id ? 'you' : memberName(controller(i))})`

  const canDouble = myTurn && game.turn === 0 && view.legalMoves.some(m => m.double)
  const useDouble = canDouble && doubleOn
  const targets = myTurn ? groupTargets(view.legalMoves, useDouble) : new Map()
  const livePending = pending && targets.has(pending.to) ? pending : null

  function move(to, ticket) {
    setPending(null)
    setDoubleOn(false)
    act(() => api.move(code, token, useDouble ? { to, ticket, double: true } : { to, ticket }))
  }

  function onStationClick(id) {
    if (busy || !targets.has(id)) return
    const tickets = targets.get(id)
    if (tickets.length === 1) move(id, tickets[0])
    else setPending({ to: id, tickets })
  }

  async function downloadRecord() {
    try {
      const rec = await api.record(code, token)
      const url = URL.createObjectURL(new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: `scotland-yard-${code}.json` })
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e.message)
    }
  }

  const connText = conn === 'online' ? 'live' : conn === 'offline' ? 'reconnecting…' : 'connecting…'

  return (
    <div className="app">
      <Board
        game={game} targets={targets} pending={livePending} onStationClick={onStationClick}
        showTargets={myTurn && !busy} mrXVisible playerLabel={playerLabel}
        legendNote={`game ${code} · ${connText}`}
      />

      <SidePanel
        game={game}
        round={currentRound(game)}
        showAllLog={view.me.role === 'mrX'}
        playerLabel={playerLabel}
        canAct={myTurn}
        waitingFor={game.winner ? null : memberName(controller(game.turn))}
        actions={<>
          <span className="muted">You are <b>{view.me.name}</b> ({view.me.role === 'mrX' ? 'Mr X' : 'detectives'})</span>
          <button className="link" onClick={onHome}>Home</button>
        </>}
        canDouble={canDouble}
        doubleOn={doubleOn}
        onToggleDouble={() => { setDoubleOn(d => !d); setPending(null) }}
        pending={livePending}
        onPickTicket={(t) => move(livePending.to, t)}
        onCancelPick={() => setPending(null)}
        noMoves={myTurn && targets.size === 0}
      >
        {error && <div className="error">{error}</div>}
        {conn !== 'online' && <div className="error">Connection lost — {connText}</div>}
        {game.winner && <button onClick={downloadRecord}>Download game record</button>}
        {footer}
      </SidePanel>

      {game.winner && !hideGameOver && (
        <Overlay
          title={game.winner === 'mrX' ? 'Mr X wins!' : 'Detectives win!'}
          actionLabel="View board"
          onAction={() => setHideGameOver(true)}
          secondaryLabel="Home"
          onSecondary={onHome}
        >
          <p>{gameOverText(game, playerLabel)}</p>
        </Overlay>
      )}
    </div>
  )
}
