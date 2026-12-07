// NEXORIA — world-sim : NpcService
// Routines quotidiennes des PNJ (travail/maison/sommeil), gardes (patrouille/combat),
// fuite des civils, deuil des familles — et MORT DÉFINITIVE :
// un PNJ mort ne respawn JAMAIS. Ses conséquences persistent dans le monde.

import { DAY_LENGTH_S, NPC_REPLACEMENT, TIME_SCALE, VILLAGE } from '../../../src/lib/game/province/world-data'
import { createNpcOs } from '../../../src/lib/game/entity-os'
import { prisma, writeSafe } from '../persistence'
import type { MonsterEnt, NpcEnt } from '../protocol'
import type { GameServer } from '../GameServer'

const WALK_CIV = 3.2
const WALK_GUARD = 4.6
const WALK_FLEE = 5.4

export class NpcService {
  constructor(private gs: GameServer) {}

  tick(dt: number, now: number) {
    const t = this.gs.world.timeOfDay
    this.tickReplacements(now)
    for (const n of this.gs.npcs.values()) {
      if (n.lifeState === 'DEAD') continue

      // Blessé grave : rester au sol, se soigner lentement (état INJURED persistant)
      if (n.lifeState === 'INJURED') {
        n.hp = Math.min(n.maxHp, n.hp + 1.2 * dt)
        if (n.hp >= n.maxHp * 0.55) {
          n.lifeState = 'ALIVE'
          n.dirty = true
          this.gs.broadcast('toast', { msg: `${n.name} se remet de ses blessures.`, kind: 'info' })
        }
        continue
      }

      // Menace la plus proche
      const threat = this.nearestThreat(n, n.isGuard ? 20 : 11)

      if (n.isGuard) {
        this.tickGuard(n, dt, now, threat)
      } else {
        this.tickCivilian(n, dt, now, t, threat)
      }
    }
  }

  private tickCivilian(n: NpcEnt, dt: number, now: number, t: number, threat: MonsterEnt | null) {
    // Invasion : les civils rentrent chez eux et S'ABRITENT (à l'intérieur,
    // un PNJ est hors de portée des raiders). Le village garde ses habitants
    // même quand personne ne peut défendre ; les dégâts se portent sur les
    // bâtiments (reconstructibles) et les gardes, pas sur les familles.
    if (this.gs.event.hasActiveInvasion()) {
      if (n.state !== 'shelter') {
        n.state = 'shelter'
        n.memory.push(`jour ${this.gs.world.dayCount} : invasion — abri chez soi`)
        n.dirty = true
      }
      const d = Math.hypot(n.homeX - n.x, n.homeZ - n.z)
      if (d < 2) {
        if (!n.inside) n.dirty = true
        n.inside = true
        n.x = n.homeX
        n.z = n.homeZ
      } else {
        this.moveTo(n, n.homeX, n.homeZ, WALK_FLEE, dt)
      }
      return
    }
    if (n.state === 'shelter') {
      // fin de l'invasion : reprise des routines normales
      n.state = 'idle'
      n.inside = false
      n.dirty = true
    }

    // Deuil : la famille d'un PNJ mort reste au domicile pendant 2 jours en jeu
    if (n.griefUntil > 0) {
      if (now < n.griefUntil) {
        n.state = 'grief'
        this.moveTo(n, n.homeX, n.homeZ, WALK_CIV, dt)
        return
      }
      n.griefUntil = 0
      n.dirty = true
    }

    if (threat && n.state !== 'flee') {
      n.state = 'flee'
      n.timer = 8
      n.memory.push(`jour ${this.gs.world.dayCount} : attaque près de ${Math.round(n.x)},${Math.round(n.z)}`)
      n.dirty = true
      return
    }
    if (n.state === 'flee') {
      this.moveTo(n, n.homeX, n.homeZ, WALK_FLEE, dt)
      n.timer -= dt
      if (n.timer <= 0 && !threat) n.state = 'idle'
      return
    }

    // Routine par heure du jour (0..24)
    const hour = (t / 3600) % 24
    const workPos = { x: n.workX, z: n.workZ }
    const homePos = { x: n.homeX, z: n.homeZ }
    if (hour >= 7 && hour < 12) {
      if (n.state === 'sleep' || n.state === 'goHome') n.inside = false
      n.state = 'goWork'
      this.moveTo(n, workPos.x, workPos.z, WALK_CIV, dt)
      if (Math.hypot(n.x - workPos.x, n.z - workPos.z) < 2.5) {
        n.state = 'work'
        this.wander(n, workPos.x, workPos.z, 6, dt, now)
      }
    } else if (hour >= 12 && hour < 13.5) {
      // pause déjeuner près du marché/auberge
      n.inside = false
      this.moveTo(n, homePos.x + 4, homePos.z, WALK_CIV, dt)
      n.state = 'idle'
    } else if (hour >= 13.5 && hour < 19) {
      n.inside = false
      this.moveTo(n, workPos.x, workPos.z, WALK_CIV, dt)
      if (Math.hypot(n.x - workPos.x, n.z - workPos.z) < 2.5) {
        n.state = 'work'
        this.wander(n, workPos.x, workPos.z, 6, dt, now)
      }
    } else if (hour >= 19 && hour < 22) {
      n.inside = false
      this.moveTo(n, homePos.x, homePos.z, WALK_CIV, dt)
      n.state = 'goHome'
    } else {
      // nuit : à l'intérieur
      n.inside = true
      n.state = 'sleep'
      n.x = homePos.x
      n.z = homePos.z
      n.dirty = true
    }
  }

  private tickGuard(n: NpcEnt, dt: number, now: number, threat: MonsterEnt | null) {
    const post = { x: n.workX, z: n.workZ }
    if (threat && n.state !== 'fight') {
      n.state = 'fight'
      n.targetId = threat.id
      return
    }
    if (n.state === 'fight') {
      const m = threat ?? (n.targetId ? this.gs.monsters.get(n.targetId) : null)
      if (!m || m.dead) {
        n.state = 'idle'
        n.targetId = null
        return
      }
      const d = Math.hypot(n.x - m.x, n.z - m.z)
      if (d > 2.4) {
        const sp = WALK_GUARD * dt
        n.x += ((m.x - n.x) / d) * sp
        n.z += ((m.z - n.z) / d) * sp
        n.dirty = true
      } else if (now - n.lastAttackAt >= 1200) {
        n.lastAttackAt = now
        const dmg = Math.max(2, Math.round(14 + Math.random() * 6))
        m.hp -= dmg
        this.gs.broadcast('combat', { by: n.id, byName: n.name, target: m.id, targetName: m.name, dmg, kind: 'guard', killed: m.hp <= 0 })
        if (m.hp <= 0) {
          // ÉVOLUTION possible même contre les gardes : kills ≥ 20 + coup fatal
          if (!this.gs.monster.maybeEvolveOnLethal(m, n.name)) {
            this.gs.combat.killMonster(m, `npc:${n.id}`)
          }
        } else if (m.state === 'idle') {
          m.state = 'chase'
          m.targetKind = 'npc'
          m.targetId = n.id
        }
      }
      return
    }
    // Patrouille autour du poste
    n.inside = false
    this.wander(n, post.x, post.z, 10, dt, now)
    n.state = 'wander'
  }

  private wander(n: NpcEnt, cx: number, cz: number, r: number, dt: number, now: number) {
    n.timer -= dt
    if (n.timer <= 0) {
      n.timer = 5 + Math.random() * 6
      const a = Math.random() * Math.PI * 2
      const rr = Math.random() * r
      n.x = cx + Math.cos(a) * rr * 0.15 + n.x * 0
      n.z = cz + Math.sin(a) * rr * 0.15
      // dérive douce vers la zone
      n.x += (cx - n.x) * 0.08
      n.z += (cz - n.z) * 0.08
      n.dirty = true
    }
  }

  private moveTo(n: NpcEnt, tx: number, tz: number, speed: number, dt: number) {
    const d = Math.hypot(tx - n.x, tz - n.z)
    if (d < 0.4) return
    const sp = Math.min(speed * dt, d)
    n.x += ((tx - n.x) / d) * sp
    n.z += ((tz - n.z) / d) * sp
    n.dirty = true
  }

  private nearestThreat(n: NpcEnt, radius: number): MonsterEnt | null {
    let best: MonsterEnt | null = null
    let bd = radius
    for (const m of this.gs.monsters.values()) {
      if (m.dead) continue
      const d = Math.hypot(m.x - n.x, m.z - n.z)
      if (d < bd) {
        bd = d
        best = m
      }
    }
    return best
  }

  // ── DÉGÂTS AUX PNJ (serveur uniquement) ──
  hurtNpc(n: NpcEnt, dmg: number, by: MonsterEnt, now: number) {
    if (n.lifeState !== 'ALIVE') return
    n.hp -= dmg
    n.dirty = true
    if (n.hp <= 0) {
      this.killNpc(n, `monster:${by.id}`, `tué par ${by.name}`)
    } else if (n.hp < n.maxHp * 0.45 && n.lifeState === 'ALIVE') {
      n.lifeState = 'INJURED'
      this.gs.broadcast('toast', { msg: `${n.name} est grièvement blessé !`, kind: 'warning' })
    } else if (!n.isGuard) {
      // déclenche la fuite immédiate
      n.state = 'flee'
      n.timer = 10
    }
  }

  // ── MORT DÉFINITIVE — jamais de respawn, conséquences persistantes ──
  killNpc(n: NpcEnt, killer: string, cause: string) {
    n.hp = 0
    n.lifeState = 'DEAD'
    n.state = 'idle'
    n.inside = false
    n.dirty = true
    const day = this.gs.world.dayCount
    const tod = this.gs.world.timeOfDay

    // 1) enregistrement irréversible en base — DURABLE : l'acte de décès et
    // l'état du PNJ passent par writeSafe (3 tentatives + log d'erreur).
    // Un `void` nu perdait l'acte en cas d'échec SQLite (mort sans trace).
    void writeSafe(`npcDeath:${n.id}`, async () => {
      await prisma.npcDeath.create({
        data: { npcId: n.id, npcName: n.name, killer, cause, dayCount: day, timeOfDay: tod },
      })
      await prisma.npc.update({
        where: { id: n.id },
        data: { lifeState: 'DEAD', hp: 0, x: n.x, z: n.z, memoryJson: JSON.stringify(n.memory.slice(-40)) },
      })
    })

    // 2) la famille réagit (deuil 2 jours en jeu)
    for (const fid of n.family) {
      const f = this.gs.npcs.get(fid)
      if (f && f.lifeState !== 'DEAD') {
        f.griefUntil = Date.now() + (DAY_LENGTH_S / 60) * 1000 * 2 // 2 jours en jeu
        f.memory.push(`jour ${day} : ${n.name} (${f.family.includes(n.id) ? 'famille' : 'proche'}) est mort — ${cause}`)
        f.dirty = true
      }
    }

    // 3) le métier devient vacant : impact économique immédiat
    if (n.profession && n.buildingId) {
      const b = this.gs.buildings.get(n.buildingId)
      if (b && b.economicFunction !== 'none' && b.economicFunction !== 'garde') {
        this.gs.world.prosperity = Math.max(0, this.gs.world.prosperity - 6)
        this.gs.world.dirty = true
        this.gs.broadcast('toast', { msg: `Le métier de ${n.profession} est vacant — Solmère s'affaiblit.`, kind: 'warning' })
      }
    }

    // 3bis) la mort ouvre une place : un nouveau venu reprendra le métier
    this.scheduleReplacement(n, day)

    // 4) conséquence événement si invasion active
    this.gs.event.onNpcDeathDuringEvent(n, killer)

    // 4bis) comptage des victimes pour l'évolution des monstres
    if (killer.startsWith('monster:')) {
      const m = this.gs.monsters.get(killer.slice('monster:'.length))
      if (m) this.gs.monster.onMonsterKill(m)
    }

    // 5) les agents Gen3ia concernés reçoivent l'information
    this.gs.gen3ia.notifyDeath(n, killer, cause)

    // 6) le monde conserve cette conséquence
    this.gs.broadcast('npc_died', { id: n.id, name: n.name, cause, day, tod })
    this.gs.broadcast('chat', { from: 'Système', text: `☠ ${n.name} est mort (${cause}). Il ne reviendra jamais.`, at: Date.now() })
    this.gs.broadcast('toast', { msg: `${n.name} est mort — mort définitive.`, kind: 'death' })
    console.log(`[permadeath] ${n.id} ${n.name} — ${cause} (jour ${day})`)
  }

  // ── REMPLACEMENT — un nouveau PNJ arrive quand un habitant meurt à jamais ──
  // La mort définitive reste IRREVERSIBLE : le défunt ne revient jamais.
  // Mais le monde vit : après NPC_REPLACEMENT.days jours en jeu, un nouveau
  // venu arrive et reprend le métier (et la maison) du défunt.
  private pending = new Map<string, { at: number; source: NpcEnt }>()

  private scheduleReplacement(n: NpcEnt, day: number) {
    if (n.faction === 'solitaire') return // l'ermite n'a pas de successeur au village
    if (this.pending.has(n.id)) return
    const delayMs = NPC_REPLACEMENT.days * DAY_LENGTH_S / TIME_SCALE * 1000
    this.pending.set(n.id, { at: Date.now() + delayMs, source: n })
    console.log(`[permadeath] remplacement planifié pour ${n.profession ?? 'sans métier'} de ${n.name} (jour ${day})`)
  }

  /** Au boot : re-dérive les remplacements en attente depuis la persistance
   * (la mort est en base, donc le rendez-vous du nouveau venu survit au
   * redémarrage du serveur). Un mort DÉJÀ remplacé ne re-planifie pas. */
  async scheduleFromPersistence() {
    const dead = [...this.gs.npcs.values()].filter((n) => n.lifeState === 'DEAD' && n.faction !== 'solitaire')
    if (!dead.length) return
    const reps = await prisma.npc.findMany({ where: { id: { startsWith: 'npc_rep_' } } })
    const delayMs = NPC_REPLACEMENT.days * DAY_LENGTH_S / TIME_SCALE * 1000
    for (const d of dead) {
      const alreadyReplaced = reps.some((r) => (r.buildingId ?? '∅') === (d.buildingId ?? '∅') && r.profession === d.profession)
      if (!alreadyReplaced && !this.pending.has(d.id)) {
        this.pending.set(d.id, { at: Date.now() + delayMs, source: d })
      }
    }
    if (this.pending.size) console.log(`[permadeath] ${this.pending.size} remplacement(s) re-planifié(s) depuis la persistance`)
  }

  /** Avance l'horloge des remplacements (isolation de test / GM). */
  forceReplacements(): number {
    let n = 0
    for (const p of this.pending.values()) p.at = Date.now()
    void n
    return this.pending.size
  }

  private tickReplacements(now: number) {
    for (const [npcId, p] of [...this.pending]) {
      if (now < p.at) continue
      this.pending.delete(npcId)
      // Condition d'activation : la place doit toujours être vacante
      if (this.gs.npcs.get(npcId)?.lifeState !== 'DEAD') continue
      this.spawnReplacement(p.source)
    }
  }

  private spawnReplacement(dead: NpcEnt) {
    const used = new Set([...this.gs.npcs.values()].map((n) => n.name))
    const name = NPC_REPLACEMENT.pool.find((c) => !used.has(c)) ?? `Nouveau venu ${Date.now() % 10000}`
    const id = `npc_rep_${Date.now()}`
    const age = NPC_REPLACEMENT.ages[Math.floor(Math.random() * NPC_REPLACEMENT.ages.length)]
    const isGuard = dead.isGuard
    const homeB = dead.homeId ? this.gs.buildings.get(dead.homeId) : null
    const workB = dead.buildingId ? this.gs.buildings.get(dead.buildingId) : null
    const homeX = homeB ? homeB.x + 2 : dead.x
    const homeZ = homeB ? homeB.z + 2 : dead.z
    const workX = workB ? workB.x + 2 : dead.x
    const workZ = workB ? workB.z + 2 : dead.z
    const hp = isGuard ? 110 : 60
    // NAISSANCE PAR L'OS ÉVOLUTIF : le nouveau venu démarre niveau 1 avec les
    // compétences de base de son métier (toutes au niveau 1) et son outillage.
    const os = createNpcOs(dead.profession, isGuard, hp, 'humain')
    const ent: NpcEnt = {
      id, name, race: 'humain', age,
      profession: dead.profession, buildingId: dead.buildingId, homeId: dead.homeId,
      family: [], personality: { prudent: true },
      x: VILLAGE.x, z: VILLAGE.z, homeX, homeZ, workX, workZ,
      hp: os.derived.maxHp, maxHp: os.derived.maxHp, level: os.level, faction: 'village',
      lifeState: 'ALIVE', os,
      memory: [`arrivé(e) après la mort de ${dead.name} pour reprendre le métier de ${dead.profession ?? 'travailleur'}`],
      isGuard, state: 'idle', timer: 0, targetId: null, lastAttackAt: 0,
      inside: false, griefUntil: 0, dirty: true, deadAt: 0,
    }
    this.gs.npcs.set(id, ent)
    void writeSafe(`npcCreate:${id}`, () =>
      prisma.npc.create({
        data: {
          id, name, race: 'humain', age, profession: ent.profession,
          buildingId: ent.buildingId, homeId: ent.homeId,
          familyJson: '[]', personalityJson: JSON.stringify(ent.personality),
          x: ent.x, z: ent.z, homeX, homeZ, workX, workZ,
          hp: os.derived.maxHp, maxHp: os.derived.maxHp, faction: 'village', isGuard,
          lifeState: 'ALIVE',
          memoryJson: JSON.stringify(ent.memory),
          osJson: JSON.stringify(os),
        },
      }))
    this.gs.broadcast('npc_arrived', { id, name, profession: ent.profession, replaces: dead.name })
    this.gs.broadcast('toast', {
      msg: `${name} arrive à ${VILLAGE.name} — ${ent.profession ?? 'nouveau bras'} prêt à travailler.`,
      kind: 'info',
    })
    this.gs.broadcast('chat', { from: 'Système', text: `${name} s'installe à Solmère et reprend le métier de ${dead.profession ?? 'travailleur'}.`, at: Date.now() })
    console.log(`[os] naissance PNJ : ${name} (${ent.profession}) — niveau ${ent.level}, ${os.skills.length} compétences de base au niveau 1`)
  }

  // Les PNJ ne quittent jamais la province : garde-fou anti-dérive Gen3ia
  validatePosition(n: NpcEnt): boolean {
    return Math.hypot(n.x - VILLAGE.x, n.z - VILLAGE.z) < 400
  }
}
