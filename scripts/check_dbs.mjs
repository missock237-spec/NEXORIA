// Compare les deux bases SQLite du projet (nouvelle instance sans .env pour nexoria.db)
const { execSync } = require('node:child_process')
function dump(label, url) {
  try {
    execSync(`rm -rf /tmp/dbcheck && mkdir -p /tmp/dbcheck && cp ${url} /tmp/dbcheck/db.sqlite`, { cwd: '/home/z/my-project/nexoria' })
    execSync(`cd /tmp/dbcheck && printf 'datasource db { provider = "sqlite"\\n  url = "file:./db.sqlite"\\n}\\n' > p.prisma && cp /home/z/my-project/nexoria/prisma/schema.prisma . && printf '\\n' >> schema.prisma`, { stdio: 'ignore' })
  } catch (e) { console.log(label, 'copy fail', String(e).slice(0, 120)); return }
}
// Simple : utiliser bun avec DATABASE_URL explicite par base
async function check(label, url) {
  const { PrismaClient } = require('@prisma/client')
  const p = new PrismaClient({ datasourceUrl: url })
  try {
    const deaths = await p.npcDeath.findMany()
    const deadNpcs = await p.npc.count({ where: { lifeState: 'DEAD' } })
    const npcs = await p.npc.count()
    const chars = await p.character.count()
    const accounts = await p.account.count()
    console.log(`— ${label} (${url})`)
    console.log(`  PNJ: ${npcs}, morts: ${deadNpcs}, actes NpcDeath: ${deaths.length}`)
    if (deaths.length) console.log('  détails:', JSON.stringify(deaths.slice(0, 8).map((d) => `${d.npcId}@j${d.dayCount}(${d.killer})`)))
    console.log(`  comptes: ${accounts}, personnages: ${chars}`)
  } catch (e) { console.log(label, 'erreur:', String(e).slice(0, 150)) }
  await p.$disconnect()
}
await check('prisma/db/nexoria.db', 'file:/home/z/my-project/nexoria/prisma/db/nexoria.db')
await check('db/custom.db (repo)', 'file:/home/z/my-project/nexoria/db/custom.db')
await check('db/custom.db (workspace)', 'file:/home/z/my-project/db/custom.db')
