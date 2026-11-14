// Vérification de l'état PNJ dans les deux bases SQLite possibles
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const dead = await p.npc.findMany({ where: { lifeState: 'DEAD' }, select: { id: true, hp: true } })
const deaths = await p.npcDeath.findMany()
console.log('DB (DATABASE_URL=' + process.env.DATABASE_URL + ')')
console.log('PNJ marqués DEAD dans Npc:', JSON.stringify(dead))
console.log('Lignes NpcDeath:', deaths.length, JSON.stringify(deaths.slice(0, 5)))
await p.$disconnect()
