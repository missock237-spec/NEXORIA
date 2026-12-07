'use client'

// NEXORIA — ProvinceScreen : écran du monde multijoueur persistant.
// HUD complet : PV/MP, XP, or, inventaire, minimap, chat, quêtes, événements,
// chantiers, dialogue Gen3ia, mort/respawn. PC (ZQSD/souris) + Android paysage.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useCreatorStore } from '@/lib/store'
import { playerInput } from '@/lib/game/runtime'
import { useMovementKeyboard, VirtualJoystick } from '@/components/ui-game/Controls'
import { provinceNet } from '@/lib/game/province/network'
import { PROVINCE_SIZE, DUNGEON, VILLAGE, CITY, QUEST_RANKS } from '@/lib/game/province/world-data'
import { ProvinceWorld, type NearTarget } from '@/components/three/province/ProvinceWorld'
import { WebGLErrorBoundary } from '@/components/three/WebGLErrorBoundary'

const OS_RANK_COLORS: Record<string, string> = {
  F: '#9aa2ad', E: '#8ce8e0', D: '#7ad87a', C: '#7ab8e8',
  B: '#c8a0e8', A: '#ffb84d', S: '#ff5c5c',
}

export function ProvinceScreen() {
  const { quality, setQuality, provinceCharacterId, setPhase, isMobile } = useCreatorStore()
  const [near, setNear] = useState<NearTarget | null>(null)
  const [showChat, setShowChat] = useState(!isMobile)
  const [chatInput, setChatInput] = useState('')
  const [portrait, setPortrait] = useState(false)
  const [showSkills, setShowSkills] = useState(false)
  const [showOffers, setShowOffers] = useState(false)
  const [showOs, setShowOs] = useState(false)
  const [, force] = useState(0)
  const inputRef = useRef(playerInput)
  const cameraDragRef = useRef(0)
  const attackRef = useRef<(skill: boolean) => void>(() => {})
  const dragActive = useRef(false)
  const lastPointer = useRef({ x: 0, y: 0 })

  useMovementKeyboard(true)

  // ── Connexion au monde persistant (état lu directement depuis le réseau) ──
  useEffect(() => {
    if (!provinceCharacterId) {
      setPhase('village')
      return
    }
    provinceNet.connect(provinceCharacterId).catch(() => {})
    const unsub = provinceNet.subscribe(() => force((v) => v + 1))
    const tick = setInterval(() => force((v) => v + 1), 400)
    return () => {
      unsub()
      clearInterval(tick)
      provinceNet.disconnect()
    }
  }, [provinceCharacterId, setPhase])

  const status = provinceNet.status

  // Orientation paysage obligatoire sur Android
  useEffect(() => {
    const check = () => setPortrait(window.innerHeight > window.innerWidth && ('ontouchstart' in window))
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // ── Interactions clavier ──
  const interact = useCallback(() => {
    if (!near) return
    if (near.kind === 'npc') provinceNet.sendInteract('npc', near.id)
    else if (near.kind === 'switch') provinceNet.sendInteract('switch', near.id)
    else if (near.kind === 'lore') provinceNet.sendInteract('lore', near.id)
    else if (near.kind === 'project') provinceNet.sendWork(near.id)
    force((v) => v + 1)
  }, [near])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') interact()
      if (e.code === 'KeyT' && near?.kind === 'project') provinceNet.sendWork(near.id)
      if (e.code === 'KeyA' && e.ctrlKey) attackRef.current?.(true)
      if (e.code === 'KeyC') setShowSkills((v) => !v)
      if (e.code === 'KeyJ') setShowOffers((v) => !v)
      if (e.code === 'KeyF') setShowOs((v) => !v)
      if (e.code === 'Enter') setShowChat(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, near])

  // ── Glissement caméra (souris) ──
  const onPointerDown = (e: React.PointerEvent) => {
    dragActive.current = true
    lastPointer.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragActive.current) return
    cameraDragRef.current += e.clientX - lastPointer.current.x
    lastPointer.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = () => {
    dragActive.current = false
  }

  const sendChat = () => {
    const t = chatInput.trim()
    if (t) provinceNet.sendChat(t)
    setChatInput('')
  }

  // ── États hors jeu ──
  if (portrait && isMobile) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#0c0a14] text-center">
        <div className="text-4xl">📱↻</div>
        <p className="mt-4 max-w-xs text-sm text-[#c8c0d8]">Tournez votre appareil en mode <b className="text-[#d4b878]">paysage</b> pour jouer à NEXORIA.</p>
      </div>
    )
  }

  if (status !== 'online') {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#0c0a14] text-center">
        <div className="mb-4 text-3xl font-black tracking-widest text-[#d4b878]">PROVINCE DE SOLMÈRE</div>
        {status === 'kicked' ? (
          <>
            <p className="max-w-md text-sm text-[#e8a0a0]">{provinceNet.kickReason}</p>
            <button onClick={() => setPhase('village')} className="mt-6 rounded-sm border border-[#b8985c66] px-6 py-2 text-xs font-bold uppercase tracking-widest text-[#d4b878]">Retour au village</button>
          </>
        ) : status === 'connecting' ? (
          <p className="animate-pulse text-sm text-[#8a80a0]">Connexion au monde persistant…</p>
        ) : (
          <>
            <p className="max-w-md text-sm text-[#e8a0a0]">Serveur de simulation injoignable ({provinceNet.kickReason ?? 'hors ligne'}).</p>
            <div className="mt-6 flex gap-3">
              <button onClick={() => provinceCharacterId && provinceNet.connect(provinceCharacterId)} className="rounded-sm border border-[#b8985c66] px-6 py-2 text-xs font-bold uppercase tracking-widest text-[#d4b878]">Réessayer</button>
              <button onClick={() => setPhase('village')} className="rounded-sm border border-[#b8985c44] px-6 py-2 text-xs font-bold uppercase tracking-widest text-[#8a80a0]">Retour au village</button>
            </div>
          </>
        )}
      </div>
    )
  }

  const self = provinceNet.self
  const dead = self?.dead ?? false
  const xpNext = 100 * Math.pow(self?.level ?? 1, 1.5)
  const activeEvent = provinceNet.events.find((e) => e.status === 'ACTIVE')
  const rankColor = (r?: string) => (r && r in QUEST_RANKS ? QUEST_RANKS[r as keyof typeof QUEST_RANKS].color : '#8a80a0')
  const RANK_COLORS: Record<string, string> = { F: rankColor('F'), E: rankColor('E'), D: rankColor('D'), C: rankColor('C'), B: rankColor('B'), A: rankColor('A'), S: rankColor('S') }

  return (
    <div
      className="relative h-screen w-full touch-none overflow-hidden bg-black select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      <WebGLErrorBoundary>
        <Canvas shadows={quality.shadows} dpr={[0.75, quality.dpr]} camera={{ fov: 60, near: 0.5, far: 300, position: [10, 12, 60] }}>
          <ProvinceWorld quality={quality} onNear={setNear} inputRef={inputRef} cameraDragRef={cameraDragRef} attackRef={attackRef} />
        </Canvas>
      </WebGLErrorBoundary>

      {/* ── HUD haut gauche : identité + barres ── */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] px-3 py-2 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="text-sm font-black tracking-wider text-[#f0e8d8]">{self?.name}</span>
          <span className="rounded-sm bg-[#2a2038] px-1.5 py-0.5 text-[10px] font-bold text-[#d4b878]">Niv. {self?.level}</span>
        </div>
        <Bar value={self?.hp ?? 0} max={self?.maxHp ?? 1} color="#c8383a" label="PV" />
        <Bar value={self?.mp ?? 0} max={self?.maxMp ?? 1} color="#3a6ac8" label="MP" />
        <div className="mt-1 h-1 w-44 overflow-hidden rounded-full bg-[#2c2438]">
          <div className="h-full bg-gradient-to-r from-[#8c6b2e] to-[#d4b878]" style={{ width: `${Math.min(100, ((self?.xp ?? 0) / xpNext) * 100)}%` }} />
        </div>
        <div className="mt-1 flex gap-3 text-[9px] uppercase tracking-widest text-[#8a80a0]">
          <span className="text-[#e8c860]">◆ {self?.gold ?? 0} or</span>
          <span>🪵 {self?.inventory?.bois ?? 0}</span>
          <span>🪨 {self?.inventory?.pierre ?? 0}</span>
          <span>⛓ {self?.inventory?.fer ?? 0}</span>
          <span>🧪 {self?.inventory?.potion ?? 0}</span>
        </div>
      </div>

      {/* ── HUD haut centre : horloge + événement ── */}
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 text-center">
        <div className="rounded-sm border border-[#b8985c44] bg-[#0c0a14cc] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#c8c0d8] backdrop-blur-sm">
          Jour {provinceNet.world.dayCount} · {String(Math.floor((provinceNet.world.timeOfDay / 3600) % 24)).padStart(2, '0')}h · Prospérité {Math.round(provinceNet.world.prosperity)}
        </div>
        {activeEvent && (
          <div className="mt-2 animate-pulse rounded-sm border border-[#e84a3a88] bg-[#2a0c0ccc] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-[#ff8a7a] backdrop-blur-sm">
            ⚠ {activeEvent.title} — {activeEvent.description}
          </div>
        )}
      </div>

      {/* ── HUD haut droite : minimap + qualité + quitter ── */}
      <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
        <div className="flex gap-2">
          <select
            value={quality.id}
            onChange={(e) => setQuality(e.target.value as 'LOW')}
            className="rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] px-1.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#c8c0d8] backdrop-blur-sm"
            aria-label="Qualité graphique"
          >
            {['LOW', 'MEDIUM', 'HIGH', 'ULTRA'].map((q) => <option key={q} value={q}>{q}</option>)}
          </select>
          <button onClick={() => setPhase('village')} className="rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#d4b878] backdrop-blur-sm">
            Village
          </button>
        </div>
        <Minimap />
      </div>

      {/* ── Quêtes actives (gauche) — rangs F→S ── */}
      {(self?.quests?.length ?? 0) > 0 && (
        <div className="pointer-events-none absolute left-3 top-40 z-10 max-w-[230px] rounded-sm border border-[#b8985c44] bg-[#0c0a14cc] px-3 py-2 backdrop-blur-sm">
          <div className="text-[9px] font-black uppercase tracking-widest text-[#8a80a0]">Quêtes (J : offres)</div>
          {self!.quests.map((q) => (
            <div key={q.id} className={`mt-1 text-[11px] ${q.done ? 'text-[#7ad87a] line-through' : 'text-[#e8d8b0]'}`}>
              {q.rank && (
                <span className="mr-1 inline-block rounded-sm px-1 text-[9px] font-black" style={{ background: `${RANK_COLORS[q.rank] ?? '#8a80a0'}33`, color: RANK_COLORS[q.rank] ?? '#8a80a0' }}>
                  {q.rank}
                </span>
              )}
              {q.title ?? q.targetName} : {q.have}/{q.need}{!q.done && ` → ${q.rewardGold} or, ${q.rewardXp} XP`}
            </div>
          ))}
        </div>
      )}

      {/* ── Effets actifs (sous les barres) ── */}
      {provinceNet.effects.length > 0 && (
        <div className="pointer-events-none absolute left-3 top-32 z-10 flex gap-1">
          {provinceNet.effects.map((e) => (
            <div key={e.id} title={`${e.n} (${e.sec}s)`} className={`rounded-sm border px-1.5 py-0.5 text-[11px] backdrop-blur-sm ${e.kind === 'buff' ? 'border-[#7ad87a66] bg-[#0c2a14cc]' : 'border-[#e84a3a66] bg-[#2a0c0ccc]'}`}>
              {e.icon}<span className="ml-0.5 text-[8px] text-[#8a80a0]">{e.sec}s</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Boutons panneau (compétences / offres) ── */}
      <div className="absolute right-3 top-[168px] z-10 flex flex-col items-end gap-1 sm:top-[212px]">
        {(self?.skillPoints ?? 0) > 0 && (
          <button onClick={() => setShowSkills(true)} className="animate-pulse rounded-sm border border-[#d4b87888] bg-[#2a2410cc] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#ffe8a0] backdrop-blur-sm">
            ✦ {self!.skillPoints} point(s) — Compétences (C)
          </button>
        )}
        <button onClick={() => setShowOffers((v) => !v)} className="rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#d4b878] backdrop-blur-sm">
          Quêtes disponibles (J) {provinceNet.offers.length > 0 && `· ${provinceNet.offers.length}`}
        </button>
        <button onClick={() => setShowOs((v) => !v)} className="rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#d4b878] backdrop-blur-sm">
          Fiche OS (F)
        </button>
      </div>

      {/* ── Panel compétences (mise à niveau PV/MP/ATK/DEF) ── */}
      {showSkills && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setShowSkills(false)}>
          <div className="w-[min(460px,90vw)] rounded-sm border border-[#b8985c66] bg-[#14101ecc] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-black uppercase tracking-widest text-[#d4b878]">Mise à niveau des compétences</div>
              <span className="rounded-sm bg-[#2a2038] px-2 py-0.5 text-[10px] font-black text-[#ffe8a0]">{self?.skillPoints ?? 0} point(s)</span>
            </div>
            <p className="mt-1 text-[11px] text-[#8a80a0]">Chaque niveau accorde 2 points. Les bonus sont permanents et serveur-autoritaires.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {([
                ['pv', `❤️ PV max ${self?.maxHp ?? 0}`, `actuels : ${self?.bonus?.pv ?? 0} pts`],
                ['mp', `💧 Mana max ${self?.maxMp ?? 0}`, `actuels : ${self?.bonus?.mp ?? 0} pts`],
                ['atk', `⚔️ Attaque ${self?.atk ?? '—'}`, `actuels : ${self?.bonus?.atk ?? 0} pts`],
                ['def', `🛡️ Défense ${self?.def ?? '—'}`, `actuels : ${self?.bonus?.def ?? 0} pts`],
              ] as const).map(([stat, label, sub]) => (
                <button
                  key={stat}
                  onClick={() => provinceNet.sendUpgrade(stat)}
                  disabled={(self?.skillPoints ?? 0) <= 0}
                  className="rounded-sm border border-[#b8985c55] bg-[#0c0a14aa] p-2 text-left active:scale-95 disabled:opacity-40"
                >
                  <div className="text-[12px] font-bold text-[#e8d8b0]">{label}</div>
                  <div className="text-[10px] text-[#8a80a0]">{sub} — cliquer pour +1 point</div>
                </button>
              ))}
            </div>
            {provinceNet.os && (
              <div className="mt-3 border-t border-[#b8985c33] pt-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-[#8a80a0]">Évolution des compétences de base (OS)</div>
                {provinceNet.os.skills.map((sk) => {
                  const lvl = provinceNet.skillLevels[sk.id] ?? sk.level
                  return (
                    <div key={sk.id} className="mt-1 flex items-center gap-2 rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-2 py-1">
                      <span className="min-w-[26px] rounded-sm bg-[#2a2038] px-1 text-center text-[10px] font-black text-[#ffe8a0]">n{lvl}</span>
                      <span className="flex-1 text-[11px] text-[#e8d8b0]">
                        {sk.name}
                        {sk.rank && <span className="ml-1 rounded-sm px-1 text-[9px] font-black text-black" style={{ background: OS_RANK_COLORS[sk.rank] ?? '#8a80a0' }}>{sk.rank}</span>}
                      </span>
                      <button
                        onClick={() => provinceNet.sendUpgrade('skill', sk.id)}
                        disabled={(self?.skillPoints ?? 0) <= 0 || lvl >= 5}
                        className="rounded-sm border border-[#d4b87855] px-2 text-[10px] font-black text-[#ffe8a0] active:scale-95 disabled:opacity-40"
                      >
                        +1
                      </button>
                    </div>
                  )
                })}
                <p className="mt-1 text-[10px] text-[#8a80a0]">Toute compétence naît au niveau 1 — 1 point par niveau (max 5).</p>
              </div>
            )}
            <button onClick={() => setShowSkills(false)} className="mt-3 min-h-[36px] w-full rounded-sm border border-[#b8985c55] text-[10px] font-black uppercase tracking-widest text-[#d4b878]">Fermer</button>
          </div>
        </div>
      )}

      {/* ── Panel FICHE OS — le système d'exploitation évolutif du héros ── */}
      {showOs && provinceNet.os && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setShowOs(false)}>
          <div className="max-h-[78vh] w-[min(540px,92vw)] overflow-y-auto rounded-sm border border-[#b8985c66] bg-[#14101ecc] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-black uppercase tracking-widest text-[#d4b878]">Fiche OS — naissance du héros</div>
              <span className="rounded-sm bg-[#2a2038] px-2 py-0.5 text-[10px] font-black text-[#8ce8e0]">entity-os v{provinceNet.os.version}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#c8c0d8]">
              <span className="font-bold text-[#ffe8a0]">{provinceNet.os.label}</span>
              <span className="rounded-sm bg-[#1c2a1c] px-1.5 py-0.5 text-[10px] font-black text-[#7ad87a]">NIVEAU {self?.level ?? provinceNet.os.level} · né au niveau {provinceNet.os.level}</span>
              <span className="text-[#8a80a0]">{provinceNet.os.archetype}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {([['force', 'Force'], ['agilite', 'Agilité'], ['vitalite', 'Vitalité'], ['esprit', 'Esprit'], ['intelligence', 'Intelligence'], ['chance', 'Chance']] as const).map(([k, lbl]) => (
                <div key={k} className="rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-2 py-1">
                  <div className="text-[9px] uppercase tracking-wider text-[#8a80a0]">{lbl}</div>
                  <div className="text-[13px] font-black text-[#e8d8b0]">{provinceNet.os!.attributes[k] ?? '—'}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5 text-center">
              {[['PV', provinceNet.os.derived.maxHp], ['MP', provinceNet.os.derived.maxMp], ['ATQ', provinceNet.os.derived.attaque], ['DÉF', provinceNet.os.derived.defense], ['VIT', provinceNet.os.derived.vitesse]].map(([lbl, val]) => (
                <div key={String(lbl)} className="rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-1 py-1">
                  <div className="text-[9px] uppercase tracking-wider text-[#8a80a0]">{lbl}</div>
                  <div className="text-[12px] font-black text-[#e8d8b0]">{val}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[10px] font-black uppercase tracking-widest text-[#8a80a0]">
              {provinceNet.os.uniqueSkills ? 'Compétences uniques — inventées par l’OS pour vous' : 'Compétences de base — toutes au niveau 1 à la naissance'}
            </div>
            {provinceNet.os.uniqueSkills && (
              <p className="mt-0.5 text-[10px] leading-snug text-[#8ce8e0]">Aucun autre joueur au monde ne possède ces compétences. L’OS les a classées par rang (F→S) et les fait évoluer.</p>
            )}
            {provinceNet.os.skills.map((sk) => {
              const lvl = provinceNet.skillLevels[sk.id] ?? sk.level
              return (
                <div key={sk.id} className="mt-1 flex items-start gap-2 rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-2 py-1.5">
                  <span className="min-w-[26px] rounded-sm bg-[#2a2038] px-1 text-center text-[11px] font-black text-[#ffe8a0]">n{lvl}</span>
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e8d8b0]">
                      {sk.name}
                      {sk.rank && <span className="rounded-sm px-1 text-[9px] font-black text-black" style={{ background: OS_RANK_COLORS[sk.rank] ?? '#8a80a0' }}>{sk.rank}</span>}
                      <span className="text-[9px] font-normal text-[#8a80a0]">· {sk.category}</span>
                    </div>
                    <div className="text-[10px] leading-snug text-[#c8c0d8]">{sk.description}</div>
                  </div>
                  <button
                    onClick={() => provinceNet.sendUpgrade('skill', sk.id)}
                    disabled={(self?.skillPoints ?? 0) <= 0 || lvl >= 5}
                    className="rounded-sm border border-[#d4b87855] px-2 py-0.5 text-[10px] font-black text-[#ffe8a0] active:scale-95 disabled:opacity-40"
                  >
                    évoluer
                  </button>
                </div>
              )
            })}
            <div className="mt-3 text-[10px] font-black uppercase tracking-widest text-[#8a80a0]">Équipement de base fourni par l'OS</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {provinceNet.os.equipment.map((eq) => (
                <span key={eq.id} className="rounded-sm border border-[#b8985c44] bg-[#0c0a14aa] px-1.5 py-0.5 text-[10px] text-[#e8d8b0]">{eq.name} <span className="text-[8px] text-[#8a80a0]">· {eq.slot}</span></span>
              ))}
            </div>
            <button onClick={() => setShowOs(false)} className="mt-3 min-h-[36px] w-full rounded-sm border border-[#b8985c55] text-[10px] font-black uppercase tracking-widest text-[#d4b878]">Fermer</button>
          </div>
        </div>
      )}

      {/* ── Panel offres de quêtes (rangs F→S) ── */}
      {showOffers && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setShowOffers(false)}>
          <div className="max-h-[70vh] w-[min(520px,92vw)] overflow-y-auto rounded-sm border border-[#b8985c66] bg-[#14101ecc] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="text-xs font-black uppercase tracking-widest text-[#d4b878]">Tableau des quêtes — rang F → S</div>
            <div className="mt-1 text-[10px] text-[#8a80a0]">Plus le rang est élevé, plus la quête est difficile (et mieux récompensée). F Facile · E Simple · D Modéré · C Éprouvant · B Périlleux · A Mortel · S Haut risque.</div>
            {provinceNet.offers.length === 0 && <p className="mt-3 text-sm text-[#8a80a0]">Aucune offre pour l'instant — la situation du village et des PNJ en génère automatiquement.</p>}
            {provinceNet.offers.map((o) => {
              const accepted = self?.quests?.some((q) => q.id === o.id && !q.done)
              return (
                <div key={o.id} className="mt-2 rounded-sm border border-[#b8985c44] bg-[#0c0a14aa] p-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-sm px-1.5 py-0.5 text-[10px] font-black" style={{ background: `${RANK_COLORS[o.rank] ?? '#8a80a0'}33`, color: RANK_COLORS[o.rank] ?? '#8a80a0' }}>RANG {o.rank}</span>
                    <span className="text-[12px] font-bold text-[#e8d8b0]">{o.title}</span>
                    <span className="ml-auto text-[9px] text-[#8a80a0]">{o.sec}s</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#c8c0d8]">{o.description}</p>
                  <div className="mt-1 flex items-center gap-3 text-[10px] text-[#8a80a0]">
                    <span>📌 {o.giverName}</span>
                    <span className="text-[#e8c860]">◆ {o.rewardGold} or</span>
                    <span>✦ {o.rewardXp} XP</span>
                    {o.rewardProsperity > 0 && <span>⌂ +{o.rewardProsperity} prospérité</span>}
                    {o.rewardEffect && <span>✨ effet bonus</span>}
                  </div>
                  {accepted ? (
                    <button onClick={() => provinceNet.sendQuestAction('abandon', o.id)} className="mt-2 min-h-[30px] w-full rounded-sm border border-[#e84a3a55] text-[10px] font-black uppercase tracking-widest text-[#ff8a7a]">Abandonner</button>
                  ) : (
                    <button onClick={() => provinceNet.sendQuestAction('accept', o.id)} className="mt-2 min-h-[30px] w-full rounded-sm border border-[#d4b87855] bg-[#2a2410aa] text-[10px] font-black uppercase tracking-widest text-[#ffe8a0] active:scale-95">Accepter</button>
                  )}
                </div>
              )
            })}
            <button onClick={() => setShowOffers(false)} className="mt-3 min-h-[36px] w-full rounded-sm border border-[#b8985c55] text-[10px] font-black uppercase tracking-widest text-[#d4b878]">Fermer</button>
          </div>
        </div>
      )}

      {/* ── Chat ── */}
      <div className="absolute bottom-3 left-1/2 z-10 w-[min(560px,52vw)] -translate-x-1/2">
        {showChat && (
          <div className="mb-1 max-h-28 overflow-y-auto rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-2 py-1 backdrop-blur-sm" style={{ scrollbarWidth: 'thin' }}>
            {provinceNet.chat.slice(-12).map((c, i) => (
              <div key={i} className="text-[11px] leading-snug">
                <span className={c.from === 'Système' || c.from === 'Héraut' ? 'font-bold text-[#d4b878]' : 'font-bold text-[#8ac8ff]'}>{c.from} :</span>{' '}
                <span className="text-[#d8d0e0]">{c.text}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-1">
          <button onClick={() => setShowChat((v) => !v)} className="rounded-sm border border-[#b8985c44] bg-[#0c0a14cc] px-2 py-1 text-[10px] font-bold text-[#8a80a0]">
            {showChat ? '▾' : '💬'}
          </button>
          {showChat && (
            <>
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') sendChat(); e.stopPropagation() }}
                placeholder="Message à la province…"
                maxLength={140}
                className="min-h-[32px] flex-1 rounded-sm border border-[#b8985c44] bg-[#0c0a14cc] px-2 text-xs text-[#f0e8d8] outline-none placeholder:text-[#6a6280]"
              />
              <button onClick={sendChat} className="min-h-[32px] rounded-sm border border-[#b8985c55] bg-[#2a2038cc] px-3 text-[10px] font-black uppercase tracking-widest text-[#d4b878]">Envoyer</button>
            </>
          )}
        </div>
      </div>

      {/* ── Invite d'interaction + boutons d'action ── */}
      {near && !dead && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-10 -translate-x-1/2 rounded-sm border border-[#b8985c66] bg-[#0c0a14cc] px-3 py-1.5 text-xs text-[#e8d8b0] backdrop-blur-sm">
          {near.kind === 'project' ? 'Travailler' : near.kind === 'npc' ? 'Parler à' : near.kind === 'switch' ? 'Activer' : near.kind === 'lore' ? 'Lire' : 'Examiner'} — <b className="text-[#d4b878]">{near.name}</b>
          {!isMobile && <span className="ml-2 rounded-sm bg-[#2a2038] px-1.5 py-0.5 text-[10px] font-bold text-[#d4b878]">E</span>}
        </div>
      )}

      {near?.kind === 'project' && !dead && (
        <div className="absolute bottom-40 right-6 z-10 flex flex-col gap-1 rounded-sm border border-[#b8985c55] bg-[#0c0a14dd] p-2 backdrop-blur-sm">
          <div className="text-center text-[9px] font-black uppercase tracking-widest text-[#8a80a0]">Déposer</div>
          {(['bois', 'pierre', 'fer'] as const).map((m) => (
            <button key={m} onClick={() => provinceNet.sendDeposit(near.id, m, 10)} className="min-h-[34px] rounded-sm border border-[#b8985c44] px-3 text-[11px] font-bold text-[#e8d8b0] active:scale-95">
              10 × {m} ({self?.inventory?.[m] ?? 0})
            </button>
          ))}
        </div>
      )}

      {/* ── Contrôles ── */}
      {isMobile && <VirtualJoystick />}
      {isMobile ? (
        <div className="absolute bottom-7 right-6 z-10 flex items-end gap-2">
          <button onClick={() => attackRef.current?.(true)} className="h-14 w-14 rounded-full border-2 border-[#5a8ac8aa] bg-[#1a2438cc] text-[10px] font-black uppercase text-[#a8d0ff] backdrop-blur active:scale-95">Sort</button>
          <button onClick={interact} className="h-14 w-14 rounded-full border-2 border-[#7ac88aaa] bg-[#122a18cc] text-[10px] font-black uppercase text-[#b0ffb8] backdrop-blur active:scale-95">Action</button>
          <button onClick={() => attackRef.current?.(false)} className="h-20 w-20 rounded-full border-2 border-[#e8a83acc] bg-[#2a1c0ccc] text-xs font-black uppercase tracking-wider text-[#ffd88a] backdrop-blur active:scale-95">Attaque</button>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-16 right-6 z-10 rounded-sm border border-[#b8985c33] bg-[#0c0a14aa] px-3 py-1.5 text-[10px] uppercase tracking-widest text-[#8a80a0] backdrop-blur-sm">
          ZQSD — Déplacer · Maj — Courir · Clic/Espace — Attaque · E — Interagir · Glisser — Caméra
        </div>
      )}

      {/* ── Toasts + butin ── */}
      <div className="pointer-events-none absolute left-1/2 top-24 z-10 flex -translate-x-1/2 flex-col items-center gap-1">
        {provinceNet.toasts.slice(-3).map((t, i) => (
          <div key={t.at + '' + i} className={`rounded-sm border px-3 py-1 text-xs backdrop-blur-sm ${t.kind === 'death' ? 'border-[#e84a3a66] bg-[#2a0c0ccc] text-[#ff8a7a]' : t.kind === 'level' ? 'border-[#d4b87866] bg-[#2a2410cc] text-[#ffe8a0]' : t.kind === 'warning' ? 'border-[#e8a83a66] bg-[#2a2010cc] text-[#ffd88a]' : 'border-[#b8985c44] bg-[#0c0a14cc] text-[#d8d0e0]'}`}>
            {t.msg}
          </div>
        ))}
        {provinceNet.lootBanner && Date.now() - provinceNet.lootBanner.at < 3500 && (
          <div className="rounded-sm border border-[#d4b87866] bg-[#2a2410cc] px-4 py-1.5 text-xs font-bold text-[#ffe8a0] backdrop-blur-sm">
            Butin : {provinceNet.lootBanner.gold} or · {provinceNet.lootBanner.drops.join(', ')}
          </div>
        )}
      </div>

      {/* ── Dialogue Gen3ia (avec offres de quête du PNJ) ── */}
      {provinceNet.dialogue && (
        <div className="absolute inset-0 z-20 flex items-end justify-center bg-black/30 pb-24" onClick={() => { provinceNet.dialogue = null; force((v) => v + 1) }}>
          <div className="w-[min(520px,86vw)] rounded-sm border border-[#b8985c66] bg-[#14101ecc] p-4 backdrop-blur-md" onClick={(e) => e.stopPropagation()}>
            <div className="text-xs font-black uppercase tracking-widest text-[#d4b878]">{provinceNet.dialogue.name}</div>
            {provinceNet.dialogue.lines.map((l, i) => (
              <p key={i} className="mt-2 text-sm leading-relaxed text-[#e8e0d0]">« {l} »</p>
            ))}
            {(provinceNet.dialogue.offers ?? []).map((o) => (
              <div key={o.id} className="mt-2 rounded-sm border border-[#b8985c44] bg-[#0c0a14aa] p-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-sm px-1.5 py-0.5 text-[10px] font-black" style={{ background: `${rankColor(o.rank)}33`, color: rankColor(o.rank) }}>RANG {o.rank}</span>
                  <span className="text-[12px] font-bold text-[#e8d8b0]">{o.title}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#c8c0d8]">{o.description}</p>
                <div className="mt-1 text-[10px] text-[#e8c860]">◆ {o.rewardGold} or · ✦ {o.rewardXp} XP</div>
                <button
                  onClick={() => { provinceNet.sendQuestAction('accept', o.id); provinceNet.dialogue = null; force((v) => v + 1) }}
                  className="mt-1 min-h-[30px] w-full rounded-sm border border-[#d4b87855] bg-[#2a2410aa] text-[10px] font-black uppercase tracking-widest text-[#ffe8a0] active:scale-95"
                >
                  Accepter cette quête
                </button>
              </div>
            ))}
            <button onClick={() => { provinceNet.dialogue = null; force((v) => v + 1) }} className="mt-3 min-h-[36px] w-full rounded-sm border border-[#b8985c55] text-[10px] font-black uppercase tracking-widest text-[#d4b878]">Fermer</button>
          </div>
        </div>
      )}

      {/* ── Écran de mort ── */}
      {dead && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#1a0505cc] backdrop-blur-sm">
          <div className="text-4xl font-black tracking-widest text-[#e84a3a]">VOUS ÊTES TOMBÉ</div>
          <p className="mt-2 text-sm text-[#c8a0a0]">Les Sentinelles vous ramènent à Solmère… ({Math.ceil(provinceNet.respawnIn)} s)</p>
        </div>
      )}
    </div>
  )
}

function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  return (
    <div className="mt-1 flex items-center gap-2">
      <span className="w-5 text-[9px] font-bold text-[#8a80a0]">{label}</span>
      <div className="h-2 w-44 overflow-hidden rounded-full bg-[#2c2438]">
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      </div>
      <span className="text-[9px] text-[#8a80a0]">{Math.round(value)}</span>
    </div>
  )
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0
    let last = 0
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw)
      if (t - last < 200) return
      last = t
      const cv = ref.current
      if (!cv) return
      const ctx = cv.getContext('2d')
      if (!ctx) return
      const S = cv.width
      const k = S / PROVINCE_SIZE
      const px = (x: number) => (x + PROVINCE_SIZE / 2) * k
      ctx.clearRect(0, 0, S, S)
      ctx.fillStyle = '#20301a'
      ctx.fillRect(0, 0, S, S)
      // zones
      ctx.fillStyle = '#31421f'
      ctx.beginPath()
      ctx.arc(px(-140), px(-110), 95 * k, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#4a4438'
      ctx.beginPath()
      ctx.arc(px(CITY.x), px(CITY.z), CITY.radius * k, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#2a2030'
      ctx.beginPath()
      ctx.arc(px(DUNGEON.x), px(DUNGEON.z), 24 * k, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#5a5240'
      ctx.beginPath()
      ctx.arc(px(VILLAGE.x), px(VILLAGE.z), 40 * k, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#d4b878'
      ctx.font = 'bold 8px sans-serif'
      ctx.fillText('Solmère', px(VILLAGE.x) - 16, px(VILLAGE.z) + 3)
      // entités
      for (const n of provinceNet.npcs.values()) {
        if (n.lifeState === 'DEAD' || n.inside) continue
        ctx.fillStyle = n.isGuard ? '#8ac8ff' : '#7ad87a'
        ctx.fillRect(px(n.x) - 1, px(n.z) - 1, 2.4, 2.4)
      }
      for (const m of provinceNet.monsters.values()) {
        ctx.fillStyle = m.raider ? '#ff7a30' : m.evo > 0 ? '#ffd23b' : '#e84a3a'
        ctx.fillRect(px(m.x) - 1.5, px(m.z) - 1.5, 3, 3)
      }
      for (const p of provinceNet.players.values()) {
        ctx.fillStyle = '#f0e8d8'
        ctx.fillRect(px(p.x) - 1.5, px(p.z) - 1.5, 3, 3)
      }
      ctx.fillStyle = '#ffd88a'
      ctx.beginPath()
      ctx.arc(px(provinceNet.selfX), px(provinceNet.selfZ), 3.2, 0, 7)
      ctx.fill()
      ctx.strokeStyle = '#d4b87888'
      ctx.strokeRect(0.5, 0.5, S - 1, S - 1)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="rounded-sm border border-[#b8985c55] bg-[#0c0a14cc] p-1 backdrop-blur-sm">
      <canvas ref={ref} width={148} height={148} className="block h-[110px] w-[110px] rounded-sm sm:h-[148px] sm:w-[148px]" aria-label="Mini-carte de la province" />
    </div>
  )
}
