// Sonde de diagnostic : quêtes (accept), effets, évolution, remplacement
import { io } from 'socket.io-client'
import { defaultAppearance } from '../src/lib/game/stats.ts'
const NEXT = 'http://localhost:3000'
const SIM = 'http://localhost:3003'
const GM = 'dev-gm-key'
const stamp = Date.now()
const email = `probe_${stamp}@nexoria.dev`

const r = await fetch(NEXT + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'NexoriaTest2026' }) })
const cookie = (r.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('nexoria_session='))?.split(';')[0]
const cr = await fetch(NEXT + '/api/characters/create', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ name: `Probe${stamp % 100000}`, race: 'humain', class: 'combattant', appearance: defaultAppearance('humain') }) })
const cd = await cr.json()
const charId = cd.character?.id
console.log('charId:', charId)

const socket = io(SIM, { transports: ['websocket'], extraHeaders: { Cookie: cookie }, reconnection: false })
const events = []
socket.onAny((ev, data) => { events.push({ ev, data, t: Date.now() }) })
socket.on('connect', () => socket.emit('hello', { characterId: charId }))
await new Promise((res) => setTimeout(res, 3000))
console.log('welcome?', !!events.find((e) => e.ev === 'welcome'))

const admin = (action, args = {}) => new Promise((res) => {
  const before = events.length
  socket.emit('admin', { key: GM, action, args })
  setTimeout(() => {
    const r = [...events.slice(before)].reverse().find((e) => e.ev === 'admin_result' && e.data?.action === action)
    res(r?.data?.data ?? null)
  }, 900)
})

// 1) Offres actuelles
const offers = await admin('quest_offers')
console.log('offres:', JSON.stringify(offers?.offers?.map((o) => `${o.id}|${o.rank}|${o.kind}|${o.title}`) ?? []))

// 2) Force invasion → attendre l'offre A → accepter
await admin('force_invasion')
await new Promise((res) => setTimeout(res, 13000))
const offers2 = await admin('quest_offers')
console.log('offres après invasion:', JSON.stringify(offers2?.offers?.map((o) => `${o.id}|${o.rank}|${o.kind}`) ?? []))
const offerA = offers2?.offers?.find((o) => o.rank === 'A')
if (offerA) {
  socket.emit('quest', { action: 'accept', questId: offerA.id })
  await new Promise((res) => setTimeout(res, 1200))
  const toasts = events.filter((e) => e.ev === 'toast').slice(-5).map((e) => e.data?.msg)
  console.log('toasts après accept:', JSON.stringify(toasts))
}

// 3) Effet poison via admin
const fx = await admin('apply_effect', { effect: 'poison' })
console.log('apply_effect:', JSON.stringify(fx))
await new Promise((res) => setTimeout(res, 1500))
const lastSnap = [...events].reverse().find((e) => e.ev === 'snapshot')
console.log('self.effects du dernier snapshot:', JSON.stringify(lastSnap?.data?.self?.effects ?? null))

// 4) Remplacement
const rep = await admin('force_replacement')
console.log('force_replacement:', JSON.stringify(rep))
await new Promise((res) => setTimeout(res, 1500))
console.log('npc_arrived reçu?', !!events.find((e) => e.ev === 'npc_arrived'))

// 5) kill_npc → force_replacement → npc_arrived
const kill = await admin('kill_npc', { id: 'npc_bruno' })
console.log('kill_npc:', JSON.stringify(kill))
const rep2 = await admin('force_replacement')
console.log('force_replacement:', JSON.stringify(rep2))
await new Promise((res) => setTimeout(res, 2000))
const arrived = events.find((e) => e.ev === 'npc_arrived')
console.log('npc_arrived:', JSON.stringify(arrived?.data ?? null))
const snap2 = [...events].reverse().find((e) => e.ev === 'snapshot')
console.log('remplaçant dans snapshot?', !!(snap2?.data?.npcs ?? []).find((n) => String(n.id).startsWith('npc_rep_')))

socket.disconnect()
process.exit(0)
