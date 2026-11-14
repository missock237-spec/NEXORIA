// NEXORIA — world-sim : EffectService
// Effets actifs (buffs/débuffs) sur les joueurs : dégâts périodiques,
// régénération, modificateurs de stats, expiration. TOUT est calculé
// ici (serveur) ; le client n'affiche que les icônes reçues en snapshot.

import { EFFECTS } from '../../../src/lib/game/province/world-data'
import type { EffectEnt, PlayerEnt } from '../protocol'
import type { GameServer } from '../GameServer'

export class EffectService {
  constructor(private gs: GameServer) {}

  /** Applique (ou rafraîchit) un effet par id — source = qui/quoi l'a infligé. */
  apply(p: PlayerEnt, effectId: string, source: string, now: number) {
    const def = EFFECTS[effectId]
    if (!def) return
    const existing = p.effects.find((e) => e.id === effectId)
    if (existing) {
      existing.until = now + def.durationMs // rafraîchit sans cumuler
      p.dirty = true
      return
    }
    const e: EffectEnt = {
      id: def.id, name: def.name, icon: def.icon, kind: def.kind,
      mods: def.mods ? { ...def.mods } : {},
      dot: def.dot ? { ...def.dot } : undefined,
      regen: def.regen ? { ...def.regen } : undefined,
      until: now + def.durationMs,
      source,
    }
    p.effects.push(e)
    p.dirty = true
    this.gs.sendToPlayer(p, 'toast', {
      msg: e.kind === 'buff' ? `${e.icon} ${e.name} !` : `${e.icon} ${e.name} — ${source} vous affecte !`,
      kind: e.kind === 'buff' ? 'level' : 'warning',
    })
  }

  /** Supprime un effet actif par id. */
  remove(p: PlayerEnt, effectId: string) {
    const before = p.effects.length
    p.effects = p.effects.filter((e) => e.id !== effectId)
    if (p.effects.length !== before) p.dirty = true
  }

  /** Multiplicateur cumulé d'une stat (atk/atkMag/def/speed) — produit des mods actifs. */
  statMult(p: PlayerEnt, stat: keyof NonNullable<EffectEnt['mods']>): number {
    let mult = 1
    for (const e of p.effects) {
      const v = e.mods?.[stat]
      if (typeof v === 'number') mult *= v
    }
    return mult
  }

  tick(dt: number, now: number) {
    void dt
    for (const p of this.gs.players.values()) {
      if (p.effects.length === 0) continue
      let expired = false
      for (const e of p.effects) {
        // Dégâts périodiques (poison, saignement, brûlure)
        if (e.dot && now >= (e.nextTickAt ?? now) && now < e.until) {
          e.nextTickAt = now + e.dot.everyMs
          this.gs.hurtPlayer(p, e.dot.dmg, e.name, now)
        }
        // Régénération périodique (bénédiction, banquet)
        if (e.regen && now >= (e.nextTickAt ?? now) && now < e.until && !p.dead) {
          e.nextTickAt = now + e.regen.everyMs
          p.hp = Math.min(p.maxHp, p.hp + e.regen.hp)
        }
        if (now >= e.until) expired = true
      }
      const before = p.effects.length
      p.effects = p.effects.filter((e) => now < e.until)
      if (expired || p.effects.length !== before) p.dirty = true
    }
  }
}
