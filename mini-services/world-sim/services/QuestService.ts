// NEXORIA — world-sim : QuestService
// Quêtes ALÉATOIRES déduites de la situation du monde et des PNJ :
// mort définitive → vengeance (B), PNJ blessé → soins (D), bâtiment en ruine
// → matériaux (C), invasion → défense (A), monstre aux portes → chasse (D),
// patrouilles/livraisons (F/E), chasse d'élite (S).
// CHAQUE quête possède des conditions d'activation (vérifiées avant l'offre
// ET à l'acceptation) et des conditions de fin explicites par kind.
// Classement par rangs F,E,D,C,B,A,S — plus le rang est élevé, plus la quête
// est difficile (volume, danger, distance) et mieux elle récompense.

import {
  CITY, DUNGEON, EFFECTS, FOREST, QUEST_BASE, QUEST_RANKS, RECONSTRUCTION_COSTS, VILLAGE,
} from '../../../src/lib/game/province/world-data'
import type { PlayerEnt, QuestRank, QuestState } from '../protocol'
import type { GameServer } from '../GameServer'

export interface QuestOffer {
  id: string
  key: string // situation source (anti-doublon + cooldown)
  rank: QuestRank
  kind: 'hunt' | 'gather' | 'visit' | 'defend'
  title: string
  description: string
  target: string
  targetName: string
  need: number
  giverNpcId: string
  giverName: string
  zone?: { x: number; z: number; r: number }
  buildingId?: string
  rewardGold: number
  rewardXp: number
  rewardItems?: Record<string, number>
  rewardEffect?: string
  rewardProsperity: number
  createdAt: number
  expiresAt: number
}

const SCAN_INTERVAL_MS = 12_000
const OFFER_TTL_MS = 120_000
const OFFER_COOLDOWN_MS = 150_000
const MAX_ACTIVE_QUESTS = 3
const MAX_OFFERS = 6

function dist(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz)
}

export class QuestService {
  offers: QuestOffer[] = []
  private scanTimer = 0
  private lastOfferAt = new Map<string, number>()
  private visitTimer = 0

  constructor(private gs: GameServer) {}

  tick(dt: number, now: number) {
    this.scanTimer += dt * 1000
    if (this.scanTimer >= SCAN_INTERVAL_MS) {
      this.scanTimer = 0
      this.scanSituations(now)
    }
    // Expiration des offres périmées
    const before = this.offers.length
    this.offers = this.offers.filter((o) => o.expiresAt > now)
    if (this.offers.length !== before) this.gs.broadcast('offers_update', { offers: this.publicOffers() })

    // Conditions de fin « visit » : zone atteinte (vérification 2 s)
    this.visitTimer += dt * 1000
    if (this.visitTimer >= 2000) {
      this.visitTimer = 0
      for (const p of this.gs.players.values()) {
        for (const q of p.quests) {
          if (q.done || q.kind !== 'visit' || !q.zone) continue
          if (dist(p.x, p.z, q.zone.x, q.zone.z) <= q.zone.r) {
            q.have = q.need
            this.completeQuest(p, q)
          }
        }
      }
    }
  }

  // ── BALAYAGE DES SITUATIONS → OFFRES ──
  private scanSituations(now: number) {
    if (this.offers.length >= MAX_OFFERS) return
    const tryOffer = (key: string, make: () => QuestOffer | null) => {
      if (this.offers.some((o) => o.key === key)) return
      const last = this.lastOfferAt.get(key) ?? 0
      if (now - last < OFFER_COOLDOWN_MS) return
      const offer = make()
      if (offer) {
        this.offers.push(offer)
        this.lastOfferAt.set(key, now)
        this.gs.broadcast('quest_available', {
          id: offer.id, rank: offer.rank, kind: offer.kind, title: offer.title,
          giverName: offer.giverName, description: offer.description,
          buildingId: offer.buildingId ?? null,
          rewardGold: offer.rewardGold, rewardXp: offer.rewardXp,
        })
        this.gs.broadcast('offers_update', { offers: this.publicOffers() })
        this.gs.broadcast('chat', {
          from: 'Héraut', text: `Nouvelle quête (rang ${offer.rank}) : ${offer.title} — ${offer.giverName}.`,
          at: now,
        })
      }
    }

    // 1) PNJ blessé → quête de soins (D) — apporter une potion
    const injured = [...this.gs.npcs.values()].find((n) => n.lifeState === 'INJURED')
    if (injured) {
      tryOffer(`soins:${injured.id}`, () => this.mkOffer({
        key: `soins:${injured.id}`, rank: 'D', kind: 'gather',
        title: `Des herbes pour ${injured.name}`,
        description: `${injured.name} se meut. Apportez-lui une potion avant qu'il ne succombe.`,
        target: 'potion', targetName: 'potions', need: 1,
        giverNpcId: injured.id, giverName: injured.name,
        rewardEffect: 'benediction',
        now,
      }))
    }

    // 2) Bâtiment gravement endommagé / en ruine → matériaux (C)
    const ruined = [...this.gs.buildings.values()].find(
      (b) => (b.state === 'HEAVILY_DAMAGED' || b.state === 'DESTROYED' || b.state === 'RUINS') && b.type !== 'mur',
    )
    if (ruined) {
      const cost = RECONSTRUCTION_COSTS[ruined.type] ?? { bois: 20, pierre: 15, fer: 4 }
      const mat = (['bois', 'pierre', 'fer'] as const).find((m) => cost[m] > 0) ?? 'bois'
      const need = Math.max(6, Math.round(cost[mat] * 0.5))
      tryOffer(`materiaux:${ruined.id}`, () => this.mkOffer({
        key: `materiaux:${ruined.id}`, rank: 'C', kind: 'gather',
        title: `Sauver ${ruined.label}`,
        description: `${ruined.label} menace de s'effondrer. Déposez ${need} × ${mat} sur le chantier.`,
        target: mat, targetName: mat, need,
        giverNpcId: 'npc_osric', giverName: 'Maire Osric',
        buildingId: ruined.id,
        now,
      }))
    }

    // 3) Invasion active → défense (A)
    const invasion = this.gs.events.find((e) => e.type === 'INVASION' && e.status === 'ACTIVE')
    if (invasion) {
      tryOffer(`defense:${invasion.id}`, () => this.mkOffer({
        key: `defense:${invasion.id}`, rank: 'A', kind: 'defend',
        title: 'Défendre Solmère',
        description: 'Les raiders marchent sur le village ! Abattez-en au moins deux pour briser la vague.',
        target: invasion.id, targetName: 'Raiders abattus', need: 2,
        giverNpcId: 'npc_roderic', giverName: 'Capitaine Roderic',
        rewardEffect: 'benediction',
        now,
      }))
    }

    // 4) Monstre aux portes du village → chasse (D)
    const menace = [...this.gs.monsters.values()].find(
      (m) => !m.dead && m.evoStage === 0 && dist(m.x, m.z, VILLAGE.x, VILLAGE.z) < VILLAGE.radius + 20,
    )
    if (menace) {
      tryOffer(`menace:${menace.id}`, () => this.mkOffer({
        key: `menace:${menace.id}`, rank: 'D', kind: 'hunt',
        title: `Chasser ${menace.name}`,
        description: `${menace.name} rôde aux abords de ${VILLAGE.name}. Abattez-le avant qu'il ne frappe.`,
        target: menace.id, targetName: menace.name, need: 1,
        giverNpcId: 'npc_roderic', giverName: 'Capitaine Roderic',
        now,
      }))
    }

    // 5) Mort définitive récente → vengeance (B) — la famille réclame justice
    const deadNpc = [...this.gs.npcs.values()].find((n) => n.lifeState === 'DEAD' && n.family.length > 0)
    if (deadNpc) {
      const heir = deadNpc.family.map((f) => this.gs.npcs.get(f)).find((f) => f && f.lifeState !== 'DEAD')
      if (heir) {
        tryOffer(`vengeance:${deadNpc.id}`, () => this.mkOffer({
          key: `vengeance:${deadNpc.id}`, rank: 'B', kind: 'hunt',
          title: `Vengeance pour ${deadNpc.name}`,
          description: `${heir.name} pleure ${deadNpc.name}. Que le sang des bêtes paie : abattez 4 monstres.`,
          target: 'rodeur', targetName: 'monstres', need: 4,
          giverNpcId: heir.id, giverName: heir.name,
          rewardEffect: 'benediction',
          now,
        }))
      }
    }

    // 6) Chasse d'élite (S) : le Colosse du donjon ou un monstre ÉVOLUÉ
    const evolved = [...this.gs.monsters.values()].find((m) => !m.dead && m.evoStage > 0)
    const boss = this.gs.monsters.get('mon_boss_colosse')
    if (evolved) {
      tryOffer(`elite:${evolved.id}`, () => this.mkOffer({
        key: `elite:${evolved.id}`, rank: 'S', kind: 'hunt',
        title: `Abattre ${evolved.name}`,
        description: `Une bête évoluée terrorise la province. Chasse haut risque : seul un héros aguerri s'y frotte.`,
        target: evolved.id, targetName: evolved.name, need: 1,
        giverNpcId: 'npc_balthus', giverName: 'Ermite Balthus',
        rewardEffect: 'inspiration',
        now,
      }))
    } else if (boss && !boss.dead && this.gs.world.prosperity >= 60) {
      tryOffer('elite:colosse', () => this.mkOffer({
        key: 'elite:colosse', rank: 'S', kind: 'hunt',
        title: "Le Colosse d'Ombrecime",
        description: "Balthus murmure : la pierre qui marche dans les ruines doit retomber. Haut risque, haute gloire.",
        target: 'colosse', targetName: 'Colosse de Pierre', need: 1,
        giverNpcId: 'npc_balthus', giverName: 'Ermite Balthus',
        rewardEffect: 'inspiration',
        now,
      }))
    }

    // 7) Saveurs aléatoires — patrouille (F) et livraison lointaine (E)
    if (Math.random() < 0.5) {
      const visit = Math.random() < 0.6
        ? { key: 'patrouille', rank: 'F' as QuestRank, title: 'Patrouille de la lisière', desc: 'Marchez jusqu’à la lisière de Sylvarune et couvrez la route.', zone: { x: FOREST.x + 60, z: FOREST.z + 60, r: 16 }, giver: 'npc_roderic', giverName: 'Capitaine Roderic' }
        : { key: 'livraison', rank: 'E' as QuestRank, title: 'Livraison à Pierrefont', desc: 'Portez les comptes du marché jusqu’à Pierrefont — la route n’est pas sûre.', zone: { x: CITY.x - 30, z: CITY.z - 30, r: 18 }, giver: 'npc_sylvin', giverName: 'Marchand Sylvin' }
      tryOffer(visit.key, () => this.mkOffer({
        key: visit.key, rank: visit.rank, kind: 'visit',
        title: visit.title, description: visit.desc,
        target: visit.zone ? `${visit.zone.x},${visit.zone.z}` : '', targetName: 'Zone atteinte', need: 1,
        giverNpcId: visit.giver, giverName: visit.giverName,
        zone: visit.zone,
        rewardEffect: Math.random() < 0.5 ? 'banquet' : undefined,
        now,
      }))
    }
  }

  private mkOffer(o: {
    key: string; rank: QuestRank; kind: 'hunt' | 'gather' | 'visit' | 'defend'
    title: string; description: string; target: string; targetName: string; need: number
    giverNpcId: string; giverName: string; zone?: { x: number; z: number; r: number }
    buildingId?: string; rewardEffect?: string; now: number
  }): QuestOffer | null {
    const giver = this.gs.npcs.get(o.giverNpcId)
    if (!giver || giver.lifeState === 'DEAD') return null // condition d'activation : donneur vivant
    const rankDef = QUEST_RANKS[o.rank]
    const volume = 1 + (o.need - 1) * 0.35
    return {
      id: `qo_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      key: o.key, rank: o.rank, kind: o.kind,
      title: o.title, description: o.description,
      target: o.target, targetName: o.targetName, need: o.need,
      giverNpcId: o.giverNpcId, giverName: giver.name,
      zone: o.zone, buildingId: o.buildingId,
      rewardGold: Math.round(QUEST_BASE.gold * rankDef.goldMult * volume),
      rewardXp: Math.round(QUEST_BASE.xp * rankDef.xpMult * volume),
      rewardItems: o.rank === 'S' ? { potion: 2 } : o.rank === 'A' ? { potion: 1 } : undefined,
      rewardEffect: o.rewardEffect,
      rewardProsperity: rankDef.prosperityBonus,
      createdAt: o.now,
      expiresAt: o.now + OFFER_TTL_MS,
    }
  }

  publicOffers() {
    return this.offers.map((o) => ({
      id: o.id, rank: o.rank, kind: o.kind, title: o.title, description: o.description,
      giverName: o.giverName, need: o.need, targetName: o.targetName,
      buildingId: o.buildingId ?? null,
      rewardGold: o.rewardGold, rewardXp: o.rewardXp, rewardProsperity: o.rewardProsperity,
      rewardEffect: o.rewardEffect, sec: Math.max(0, Math.round((o.expiresAt - Date.now()) / 1000)),
    }))
  }

  // ── ACTIVATION — conditions revérifiées à l'acceptation ──
  accept(p: PlayerEnt, offerId: string): { ok: boolean; msg: string } {
    const offer = this.offers.find((o) => o.id === offerId)
    if (!offer) return { ok: false, msg: 'Quête introuvable ou expirée.' }
    if (p.quests.some((q) => q.id === offer.id && !q.done)) return { ok: false, msg: 'Vous suivez déjà cette quête.' }
    if (p.quests.filter((q) => !q.done).length >= MAX_ACTIVE_QUESTS) {
      return { ok: false, msg: `Trop de quêtes actives (max ${MAX_ACTIVE_QUESTS}).` }
    }
    if (p.level < QUEST_RANKS[offer.rank].minLevel) {
      return { ok: false, msg: `Rang ${offer.rank} : niveau ${QUEST_RANKS[offer.rank].minLevel} requis.` }
    }
    const giver = this.gs.npcs.get(offer.giverNpcId)
    if (!giver || giver.lifeState === 'DEAD') return { ok: false, msg: 'Le donneur de la quête n’est plus.' }
    // Condition d'activation propre au kind (la situation doit toujours exister)
    switch (offer.kind) {
      case 'defend':
        if (!this.gs.events.some((e) => e.id === offer.target && e.status === 'ACTIVE')) {
          return { ok: false, msg: 'L’invasion est déjà terminée.' }
        }
        break
      case 'hunt':
        if (offer.target.startsWith('mon_') && !this.gs.monsters.get(offer.target)) {
          return { ok: false, msg: 'La bête traquée a disparu.' }
        }
        break
    }
    const q: QuestState = {
      id: offer.id, kind: offer.kind, rank: offer.rank, title: offer.title,
      target: offer.target, targetName: offer.targetName, need: offer.need, have: 0,
      rewardGold: offer.rewardGold, rewardXp: offer.rewardXp,
      rewardItems: offer.rewardItems, rewardEffect: offer.rewardEffect,
      rewardProsperity: offer.rewardProsperity,
      giverNpcId: offer.giverNpcId, zone: offer.zone, buildingId: offer.buildingId,
      done: false, createdAt: Date.now(),
    }
    p.quests.push(q)
    p.dirty = true
    this.gs.sendToPlayer(p, 'toast', { msg: `Quête acceptée (rang ${offer.rank}) : ${offer.title}.`, kind: 'level' })
    return { ok: true, msg: offer.title }
  }

  abandon(p: PlayerEnt, questId: string) {
    const before = p.quests.length
    p.quests = p.quests.filter((q) => q.id !== questId)
    if (p.quests.length !== before) {
      p.dirty = true
      this.gs.sendToPlayer(p, 'toast', { msg: 'Quête abandonnée.', kind: 'info' })
    }
  }

  // ── CONDITIONS DE FIN PAR KIND ──

  /** hunt : progression sur abattage (cible par typeId OU id précis) */
  onMonsterKilledByPlayer(p: PlayerEnt, monsterId: string, monsterType: string) {
    for (const q of p.quests) {
      if (q.done || q.kind !== 'hunt') continue
      if (q.target !== monsterType && q.target !== monsterId) continue
      q.have++
      p.dirty = true
      if (q.have >= q.need) this.completeQuest(p, q)
      else this.gs.sendToPlayer(p, 'toast', { msg: `[${q.rank}] ${q.title} : ${q.have}/${q.need} ${q.targetName}.`, kind: 'info' })
    }
  }

  /** gather matériaux : progression sur dépôt de chantier */
  onDeposit(p: PlayerEnt, buildingId: string, material: string, amount: number) {
    for (const q of p.quests) {
      if (q.done || q.kind !== 'gather') continue
      if (q.target !== material) continue
      if (q.buildingId && q.buildingId !== buildingId) continue
      if (!q.buildingId) continue // les gathers sans chantier (soins) passent par le dialogue
      q.have = Math.min(q.need, q.have + amount)
      p.dirty = true
      if (q.have >= q.need) this.completeQuest(p, q)
      else this.gs.sendToPlayer(p, 'toast', { msg: `[${q.rank}] ${q.title} : ${q.have}/${q.need} ${q.targetName}.`, kind: 'info' })
    }
  }

  /** gather soins : remise au PNJ via dialogue (consomme la potion) */
  tryTurnInGather(p: PlayerEnt, npcId: string): string | null {
    for (const q of p.quests) {
      if (q.done || q.kind !== 'gather' || q.buildingId) continue
      if (q.giverNpcId !== npcId) continue
      const have = p.inventory[q.target] ?? 0
      if (have < q.need) return `Il vous manque ${q.need - have} × ${q.targetName}.`
      p.inventory[q.target] = have - q.need
      q.have = q.need
      p.dirty = true
      this.completeQuest(p, q)
      return null
    }
    return null
  }

  /** defend : progression sur raider abattu */
  onRaiderKilledByPlayer(p: PlayerEnt, eventId: string) {
    for (const q of p.quests) {
      if (q.done || q.kind !== 'defend' || q.target !== eventId) continue
      q.have++
      p.dirty = true
      if (q.have >= q.need) this.completeQuest(p, q)
      else this.gs.sendToPlayer(p, 'toast', { msg: `[A] Défense de Solmère : ${q.have}/${q.need} raiders.`, kind: 'info' })
    }
  }

  /** Fin d'une invasion : les defend non achevées échouent honnêtement. */
  onInvasionEnd(eventId: string, repelled: boolean) {
    for (const p of this.gs.players.values()) {
      for (const q of p.quests) {
        if (q.done || q.kind !== 'defend' || q.target !== eventId) continue
        q.done = true
        p.dirty = true
        if (repelled && q.have >= q.need) {
          this.grantRewards(p, q)
        } else {
          this.gs.sendToPlayer(p, 'toast', { msg: `Quête échouée : ${q.title} (invasion terminée sans assez de raiders abattus).`, kind: 'warning' })
        }
      }
    }
    this.offers = this.offers.filter((o) => !(o.kind === 'defend' && o.target === eventId))
    this.gs.broadcast('offers_update', { offers: this.publicOffers() })
  }

  // ── ACCOMPLISSEMENT + RÉCOMPENSES ──
  completeQuest(p: PlayerEnt, q: QuestState) {
    if (q.done) return
    q.done = true
    p.dirty = true
    this.grantRewards(p, q)
  }

  /** Système de récompense à l'accomplissement : or, XP, objets, effet, prospérité. */
  private grantRewards(p: PlayerEnt, q: QuestState) {
    p.gold += q.rewardGold
    if (q.rewardItems) {
      for (const [item, n] of Object.entries(q.rewardItems)) {
        p.inventory[item] = (p.inventory[item] ?? 0) + n
      }
    }
    if (q.rewardProsperity) {
      this.gs.world.prosperity = Math.min(200, this.gs.world.prosperity + q.rewardProsperity)
      this.gs.world.dirty = true
    }
    this.gs.addXp(p, q.rewardXp)
    if (q.rewardEffect && EFFECTS[q.rewardEffect]) {
      this.gs.effects.apply(p, q.rewardEffect, `Quête ${q.rank}`, Date.now())
    }
    const items = q.rewardItems ? Object.entries(q.rewardItems).map(([i, n]) => `${n} ${i}`).join(', ') : ''
    this.gs.sendToPlayer(p, 'quest_completed', {
      questId: q.id, rank: q.rank, title: q.title,
      gold: q.rewardGold, xp: q.rewardXp, items: q.rewardItems ?? {}, effect: q.rewardEffect ?? null,
    })
    this.gs.sendToPlayer(p, 'toast', {
      msg: `🏆 Quête ${q.rank} accomplie : ${q.title} — +${q.rewardGold} or, +${q.rewardXp} XP${items ? `, ${items}` : ''}${q.rewardEffect ? ', effet bénéfique' : ''}.`,
      kind: 'level',
    })
    this.gs.broadcast('chat', {
      from: 'Héraut',
      text: `${p.name} a accompli « ${q.title} » (rang ${q.rank}). ${VILLAGE.name} prospère (+${q.rewardProsperity}).`,
      at: Date.now(),
    })
  }
}
