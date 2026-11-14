// Nettoyage de la base de développement : remet le monde dans un état sain
// (les dégâts observés proviennent d'invasions de test sans défenseurs).
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()

// 1) PNJ : ressusciter tous les morts (état de jeu initial : village vivant)
const dead = await p.npc.findMany({ where: { lifeState: { not: 'ALIVE' } } })
for (const n of dead) {
  await p.npc.update({ where: { id: n.id }, data: { lifeState: 'ALIVE', hp: n.maxHp } })
  console.log('PNJ ressuscité:', n.id)
}

// 2) Actes de décès de test supprimés (le monde repart propre)
const del = await p.npcDeath.deleteMany({})
console.log('NpcDeath supprimés:', del.count)

// 2bis) Les PNJ de remplacement (npc_rep_*) sont purgés : un reset repart
// d'un monde vierge où chaque future mort définitive devra être remplacée.
const rep = await p.npc.deleteMany({ where: { id: { startsWith: 'npc_rep_' } } })
console.log('PNJ de remplacement purgés:', rep.count)

// 3) Bâtiments remis en état INTACT plein PV + projets de chantier purgés
const b = await p.building.updateMany({ data: { state: 'INTACT', hp: 9999 } })
console.log('Bâtiments remis à INTACT:', b.count)
// hp réel = maxHp : Prisma ne peut pas référencer maxHp dans updateMany → SQL brut
await p.$executeRawUnsafe('UPDATE Building SET hp = maxHp')
const prj = await p.constructionProject.deleteMany({})
console.log('Projets de chantier purgés:', prj.count)

// 4) État du monde : jour 1, 08:00, prospérité 100, événements de test purgés
const w = await p.worldState.updateMany({ data: { timeOfDay: 8 * 3600, dayCount: 1, prosperity: 100, weather: 'clair', simTicks: 0 } })
console.log('WorldState réinitialisés:', w.count)
const ev = await p.worldEvent.deleteMany({})
console.log('WorldEvents purgés:', ev.count)

// 5) Donjon remis à neuf
const d = await p.dungeonState.updateMany({ data: { doorHp: 120, doorState: 'INTACT', bossAlive: true, bossRespawnAt: null, switchesJson: '[]', chestsJson: '[]' } })
console.log('Donjons remis à neuf:', d.count)

await p.$disconnect()
console.log('✅ Base de développement nettoyée')
