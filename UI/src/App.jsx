import { useEffect, useState } from 'react'
import './App.css'

import Home from './Home.jsx'
import LocalGame from './LocalGame.jsx'
import OnlineGame from './online/OnlineGame.jsx'
import { sessions } from './net.js'

// Screens are picked from the query string: ?local, ?game=CODE, or nothing (home).
// ?game=CODE&t=TOKEN is a personal seat link: the token is saved and stripped.
function readRoute() {
  const q = new URLSearchParams(window.location.search)
  const code = q.get('game')?.toUpperCase()
  if (code && q.get('t')) {
    if (!sessions.get(code)) sessions.save(code, q.get('t'), '')
    window.history.replaceState(null, '', `?game=${code}`)
  }
  if (code) return { screen: 'online', code }
  if (q.has('local')) return { screen: 'local' }
  return { screen: 'home' }
}

export default function App() {
  const [route, setRoute] = useState(readRoute)

  useEffect(() => {
    const onPop = () => setRoute(readRoute())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  function go(search) {
    window.history.pushState(null, '', search || window.location.pathname)
    setRoute(readRoute())
  }

  const home = () => go('')
  if (route.screen === 'local') return <LocalGame onHome={home} />
  if (route.screen === 'online') return <OnlineGame key={route.code} code={route.code} onHome={home} />
  return <Home onLocal={() => go('?local')} onOpenGame={(code) => go(`?game=${code}`)} />
}
