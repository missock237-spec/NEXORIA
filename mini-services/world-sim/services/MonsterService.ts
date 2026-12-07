// NEXORIA — world-sim : MonsterService
// 1) SPANNER DE MONSTRES ALÉATOIRES : le monde crée périodiquement des
//    variantes sauvages (hors village/habitations) pour nourrir chasses
//    et dangers — avec un plafond de population.
// 2) SUIVI DES KILLS : chaque victime (joueur ou PNJ) incrémenté le compteur
//    du monstre ; les monstres à id stable persistent leur état en base.
// 3) ÉVOLUTION : kills ≥ 20 ET (coup fatal OU danger réel de mort ≤ 15 % PV)
//    → le monstre évolue : TOUTES ses capacités ×1.3, apparence modifiée,
//    il survit et devient une menace de rang supérieur.

import {
  EVOLUTION, MINI_BOSS, MONSTER, MONSTER_VARIANTS, VILLAGE, WILD_ZONES,
} from '../../../src/lib/game/province/world-data'
import { loadMonsterStates, saveMonsterState } from '../persistence'
import { OS_MONSTER_VARIANTS, createMonsterOs } from '../../../src/lib/game/entity-os'
import type { EntityOs } from '../../../src/lib/game/entity-os'
import type { MonsterEnt } from '../protocol'
import type { GameServer } from '../GameServer'

const SPAWN_INTERVAL_MS = 24_000
const WILD_CAP = 14 // plafond de monstres sauvages vivants (hors raiders/mini-boss)

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}
function weightedVariant() {
  const total = MONSTER_VARIANTS.reduce((s, v) => s + v.weight, 0)
  let r = Math.random() * total
  for (const v of MONSTER_VARIANTS) {
    r -= v.weight
    if (r <= 0) return v
  }
  return MONSTER_VARIANTS[0]
}

export class MonsterService {
  private spawnTimer = 0

  constructor(private gs: GameServer) {}

  /** Recharge l'état persistant (kills/évolution) des monstres à id stable. */
  async loadPersistentStates() {
    const states = await loadMonsterStates()
    for (const m of this.gs.monsters.values()) {
      const st = states.get(m.id)
      if (st) {
        m.kills = st.kills
        m.evoStage = st.evoStage
        if (st.os) m.os = st.os // la fiche OS survit au redémarrage
        if (st.evoStage > 0) this.applyEvolvedStats(m, st.evoStage, true)
      }
    }
    // Toute bête sans fiche (sémis initial antérieur) reçoit sa naissance OS
    for (const m of this.gs.monsters.values()) {
      if (!m.os) this.attachOs(m)
    }
    const evolved = [...this.gs.monsters.values()].filter((m) => m.evoStage > 0).length
    if (evolved) console.log(`[monstres] ${evolved} monstre(s) évolué(s) restauré(s) depuis la base`)
    console.log(`[os] ${this.gs.monsters.size} fiches OS de monstres actives (toutes nées niveau 1)`)
  }

  tick(dt: number, now: number) {
    // Spawner : une variante sauvage périodique tant que le plafond n'est pas atteint
    this.spawnTimer += dt * 1000
    if (this.spawnTimer >= SPAWN_INTERVAL_MS) {
      this.spawnTimer = 0
      const wildAlive = [...this.gs.monsters.values()].filter((m) => !m.dead && !m.raider && m.evoStage === 0).length
      if (wildAlive < WILD_CAP) this.spawnRandomWildMonster()
    }

    // Évolution « danger réel de mort » : un monstre requin (≥ kills requis)
    // réduit à EVOLUTION.dangerHpRatio de ses PV pendant un combat évolue
    // au lieu de mourir — ses capacités bondissent de 30 %.
    for (const m of this.gs.monsters.values()) {
      if (m.dead || m.evoStage >= EVOLUTION.maxEvoStage) continue
      if (m.kills >= EVOLUTION.killsRequired && m.hp > 0 && m.hp / m.maxHp <= EVOLUTION.dangerHpRatio) {
        this.evolve(m, 'danger de mort')
      }
    }
  }

  /** Crée une variante sauvage aléatoire dans une zone hors des habitations. */
  spawnRandomWildMonster(): MonsterEnt {
    const zone = pick(WILD_ZONES)
    const a = Math.random() * Math.PI * 2
    const rr = Math.random() * zone.r
    const x = zone.x + Math.cos(a) * rr
    const z = zone.z + Math.sin(a) * rr
    const v = weightedVariant()
    const id = `mon_wild_${Date.now()}_${Math.floor(Math.random() * 1000)}`
    // NAISSANCE PAR L'OS ÉVOLUTIF : attributs de départ dérivés de la fiche,
    // compétences instinctives toutes au niveau 1.
    const os = createMonsterOs(
      MONSTER.typeId,
      v.prefix,
      {
        maxHp: Math.round(MONSTER.hp * v.hpMult), maxMp: 0,
        attaque: Math.round(MONSTER.damage * v.dmgMult),
        defense: 2, vitesse: MONSTER.speed * v.spdMult,
      },
      v.prefix.toLowerCase(),
    )
    const m: MonsterEnt = {
      id, spawnId: null, typeId: MONSTER.typeId, name: v.prefix,
      level: os.level,
      hp: os.derived.maxHp, maxHp: os.derived.maxHp,
      damage: os.derived.attaque, speed: os.derived.vitesse,
      x, z, homeX: x, homeZ: z,
      state: 'idle', targetKind: null, targetId: null, lastAttackAt: 0,
      dead: false, respawnAt: 0, raider: false, eventId: null,
      kills: 0, evoStage: 0, affinity: v.affinity, os, dirty: false,
    }
    this.gs.monsters.set(id, m)
    console.log(`[os] naissance : ${m.name} — niveau ${m.level}, ${os.skills.length} compétences de base (${os.skills.map((sk) => `n${sk.level}`).join(', ')})`)
    return m
  }

  /** Fiche OS d'un monstre existant (spawn fixe, mini-boss) — déterministe. */
  attachOs(m: MonsterEnt): EntityOs {
    const derived = m.typeId === 'colosse' || m.id.startsWith('mon_boss')
      ? { maxHp: MINI_BOSS.hp, maxMp: 0, attaque: MINI_BOSS.damage, defense: 10, vitesse: MINI_BOSS.speed }
      : { maxHp: MONSTER.hp, maxMp: 0, attaque: MONSTER.damage, defense: 2, vitesse: MONSTER.speed }
    const os = createMonsterOs(m.typeId, m.typeId === 'colosse' ? 'Colosse de Pierre' : m.name, derived)
    m.os = os
    m.level = os.level // TOUTES les entités naissent au niveau 1
    return os
  }

  /** Un monstre (ou un de ses congénères ?) a abattu une victime — compteur + persistance. */
  onMonsterKill(m: MonsterEnt) {
    m.kills++
    if (this.hasStableId(m)) saveMonsterState({ id: m.id, kills: m.kills, evoStage: m.evoStage, os: m.os })
  }

  /** Id stable = survive au redémarrage (point d'apparition fixe ou mini-boss). */
  private hasStableId(m: MonsterEnt): boolean {
    return m.spawnId !== null || m.id.startsWith('mon_boss')
  }

  /**
   * Condition d'évolution au seuil de la mort (coup fatal reçu).
   * Retourne TRUE si le monstre évolue et SURVIT (le appelant doit ABANDONNER la mort).
   */
  maybeEvolveOnLethal(m: MonsterEnt, byName: string): boolean {
    if (m.dead) return false
    if (m.evoStage >= EVOLUTION.maxEvoStage) return false
    if (m.kills < EVOLUTION.killsRequired) return false
    // condition 2 : coup fatal = danger réel de mort
    this.evolve(m, `coup fatal de ${byName}`)
    return true
  }

  /** Métamorphose : toutes les capacités ×1.3, apparence changée, il survit. */
  evolve(m: MonsterEnt, trigger: string) {
    m.evoStage++
    this.applyEvolvedStats(m, m.evoStage, false)
    m.hp = Math.round(m.maxHp * EVOLUTION.healOnEvolveRatio)
    m.state = 'chase'
    m.targetKind = null
    m.targetId = null
    m.dirty = true
    saveMonsterState({ id: m.id, kills: m.kills, evoStage: m.evoStage, os: m.os })
    this.gs.broadcast('monster_evolved', { id: m.id, name: m.name, level: m.level, stage: m.evoStage })
    this.gs.broadcast('toast', {
      msg: `⚠ ${m.name} vient d'ÉVOLUER (${trigger}) ! Ses capacités bondissent de 30 %.`,
      kind: 'death',
    })
    this.gs.broadcast('chat', { from: 'Héraut', text: `${m.name} a survécu à la mort et s'est métamorphosé…`, at: Date.now() })
    console.log(`[monstres] ÉVOLUTION : ${m.name} (kills=${m.kills}, déclencheur=${trigger})`)
  }

  /** Applique les bonus multiplicatifs de l'évolution — déterministe :
   * stats de base du stade 0 (définitions partagées) × 1.3^stade. */
  private applyEvolvedStats(m: MonsterEnt, stage: number, silent: boolean) {
    const base = this.baseStatsOf(m)
    const factor = Math.pow(EVOLUTION.statMult, stage)
    m.maxHp = Math.round(base.maxHp * factor)
    m.damage = Math.round(base.damage * factor)
    m.speed = base.speed * factor
    m.level = base.level + 2 * stage
    m.name = stage > 0 && !m.name.includes('Évolué') ? `${m.name} Évolué` : m.name
    // La fiche OS suit l'évolution : capacités dérivées ×1.3^stade (les
    // COMPÉTENCES gardent leur niveau acquis — c'est l'évolution du corps)
    if (m.os) {
      m.os.derived = {
        maxHp: m.maxHp, maxMp: m.os.derived.maxMp,
        attaque: m.damage, defense: m.os.derived.defense, vitesse: m.speed,
      }
      m.os.label = m.name
      if (!silent) saveMonsterState({ id: m.id, kills: m.kills, evoStage: m.evoStage, os: m.os })
    }
    void silent
  }

  /** Stats de base (stade 0) d'un monstre à id stable — déterministes. */
  private baseStatsOf(m: MonsterEnt): { maxHp: number; damage: number; speed: number; level: number } {
    if (m.typeId === 'colosse' || m.id.startsWith('mon_boss')) {
      return { maxHp: MINI_BOSS.hp, damage: MINI_BOSS.damage, speed: MINI_BOSS.speed, level: MINI_BOSS.level }
    }
    return { maxHp: MONSTER.hp, damage: MONSTER.damage, speed: MONSTER.speed, level: MONSTER.level }
  }

  /** Distance de sécurité : les monstres sauvages ne naissent jamais dans le village. */
  static isOutsideSettlements(x: number, z: number): boolean {
    const dV = Math.hypot(x - VILLAGE.x, z - VILLAGE.z)
    return dV > VILLAGE.radius + 15
  }
}
