// Debug : connexion au world-sim et dump de welcome.npcs
import { io } from 'socket.io-client'
import { defaultAppearance } from '../src/lib/game/stats.ts'
const SIM = 'http://localhost:3003'
const NEXT = 'http://localhost:3000'
const stamp = Date.now()
const email = `dbg_${stamp}@nexoria.dev`

const r = await fetch(NEXT + '/api/auth/register', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email, password: 'Passw0rd!123' }),
})
const cookie = (r.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('nexoria_session='))?.split(';')[0]
const cr = await fetch(NEXT + '/api/characters/create', {
  method: 'POST', headers: { 'content-type': 'application/json', cookie },
  body: JSON.stringify({ name: `Dbg${stamp % 100000}`, race: 'humain', class: 'combattant', appearance: defaultAppearance('humain') }),
})
const cd = await cr.json()
const charId = cd.character?.id ?? cd.characterId ?? cd.id
console.log('characterId:', charId, 'status:', cr.status, JSON.stringify(cd).slice(0, 200))

const socket = io(SIM, { transports: ['websocket'], extraHeaders: { Cookie: cookie }, reconnection: false, timeout: 6000 })
socket.onAny((ev, data) => {
  if (ev === 'welcome') {
    const npcs = data.npcs ?? []
    console.log('welcome reçu. npcs:', npcs.length)
    console.log('échantillon:', JSON.stringify(npcs.slice(0, 5)))
    console.log('ls values:', [...new Set(npcs.map((n) => n.ls))])
    console.log('ids:', npcs.map((n) => n.id).join(', '))
    socket.disconnect()
    process.exit(0)
  }
  if (ev === 'kick') { console.log('KICK:', JSON.stringify(data)); process.exit(1) }
})
socket.on('connect', () => socket.emit('hello', { characterId: charId }))
socket.on('connect_error', (e) => { console.log('connect_error:', e.message); process.exit(1) })
setTimeout(() => { console.log('timeout sans welcome'); process.exit(1) }, 8000)
