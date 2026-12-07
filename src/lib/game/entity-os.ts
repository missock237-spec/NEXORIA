// NEXORIA — Système d'exploitation évolutif du monde (Entity OS)
// ═══════════════════════════════════════════════════════════════════
// LE MOTEUR CENTRAL qui crée et fait vivre le monde en continu.
// Toute entité de NEXORIA (monstre, PNJ, joueur) naît par CE moteur :
//   • elle démarre TOUJOURS au niveau 1 (aucune entité pré-faite) ;
//   • elle reçoit ses attributs de départ (force, agilité, vitalité,
//     esprit, intelligence, chance) et ses capacités dérivées ;
//   • elle reçoit ses COMPÉTENCES DE BASE — toutes au niveau 1 ;
//   • elle reçoit son ÉQUIPEMENT DE BASE (outillage d'archétype).
// Le moteur tourne en continu côté serveur : il naît des monstres
// (spawner, raiders), des PNJ (sélection initiale, nouveau-venus
// remplaçant un défunt) et des joueurs (création de personnage).
// L'évolution est possible ensuite (niveaux, compétences améliorées),
// mais l'état de naissance est TOUTEFOIS toujours « tout à 1 ».

import type { Stats } from './types'
import { CLASSES, EQUIPMENT_CATALOG, getClass } from './classes'
import { computeStats } from './stats'

export const OS_VERSION = 3 // version du moteur d'exploitation

export type OsKind = 'player' | 'npc' | 'monster'

export interface OsSkill {
  id: string
  name: string
  description: string
  category: string // combat | magie | métier | commune | instinct
  level: number // 1 à la naissance — l'OS peut ensuite l'élever (évolution)
  rank?: string // classification de l'OS intelligent (F→S)
  power?: number // score de puissance 0-99 (base du rang)
}

export interface OsEquipmentItem {
  id: string
  name: string
  slot: string
  tier: 'base' // tout équipement de naissance est de tier « base »
}

export interface EntityOs {
  engine: 'entity-os'
  version: number
  kind: OsKind
  archetype: string // classe (joueur) | profession (PNJ) | typeId/variante (monstre)
  label: string // libellé d'archétype (ex. « Mage », « forgeron », « Rôdeur Glacé »)
  bornAt: number // horodatage de naissance par l'OS
  level: number // 1 à la naissance — TOUTES les entités commencent au niveau 1
  attributes: Stats // attributs de départ
  derived: {
    maxHp: number
    maxMp: number
    attaque: number
    defense: number
    vitesse: number
  }
  skills: OsSkill[] // compétences de base — TOUTES au niveau 1
  equipment: OsEquipmentItem[] // équipement de base
  uniqueSkills?: boolean // vrai si les compétences sont uniques au monde (OS intelligent)
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

// Compétences COMMUNES reçues par toute entité pensante (joueurs, PNJ)
const COMMON_THINKING: Omit<OsSkill, 'level'>[] = [
  { id: 'endurance', name: 'Endurance', description: 'Courir, travailler et lutter plus longtemps sans s’épuiser.', category: 'commune' },
  { id: 'perception', name: 'Perception', description: 'Remarquer ce qui se cache : bruits, traces, silhouettes.', category: 'commune' },
]

// Compétences INSTINCTIVES reçues par toute bête (monstres)
const COMMON_BEAST: Omit<OsSkill, 'level'>[] = [
  { id: 'instinct_chasse', name: 'Instinct de chasse', description: 'Repérer une proie vivante à distance et en affamer la piste.', category: 'instinct' },
  { id: 'survie_sauvage', name: 'Survie sauvage', description: 'Supporter la nuit, la faim et les blessures sans assistance.', category: 'instinct' },
]

// ── Archétypes MONSTRES — attributs de départ + capacités dérivées ──
// Les valeurs dérivées correspondent aux équilibres de combat du monde
// (MONSTER / MINI_BOSS de world-data), l'OS en devient la source.
export const MONSTER_ARCHETYPES: Record<string, {
  label: string
  attributes: Stats
  derived: EntityOs['derived']
  skills: Omit<OsSkill, 'level'>[]
}> = {
  rodeur: {
    label: 'Rôdeur',
    attributes: { force: 10, agilite: 12, vitalite: 9, esprit: 4, intelligence: 5, chance: 6 },
    derived: { maxHp: 55, maxMp: 0, attaque: 9, defense: 2, vitesse: 4.4 },
    skills: [
      { id: 'morsure', name: 'Morsure', description: 'Attaque directe de la bête : rapide et brutale.', category: 'instinct' },
      { id: 'rugissement', name: 'Rugissement', description: 'Fait fuir les plus timides et appelle les congénères.', category: 'instinct' },
    ],
  },
  colosse: {
    label: 'Colosse de Pierre',
    attributes: { force: 26, agilite: 4, vitalite: 30, esprit: 2, intelligence: 3, chance: 2 },
    derived: { maxHp: 420, maxMp: 0, attaque: 26, defense: 10, vitesse: 2.6 },
    skills: [
      { id: 'frappe_ebranlante', name: 'Frappe ébranlante', description: 'Fait trembler le sol sous les pieds de ses ennemis.', category: 'instinct' },
      { id: 'peau_de_pierre', name: 'Peau de pierre', description: 'Absorbe les coups comme un édifice antique.', category: 'instinct' },
    ],
  },
  raider: {
    label: 'Raider des Confins',
    attributes: { force: 14, agilite: 11, vitalite: 10, esprit: 3, intelligence: 6, chance: 5 },
    derived: { maxHp: 75, maxMp: 0, attaque: 12, defense: 4, vitesse: 4.0 },
    skills: [
      { id: 'taille_crochu', name: 'Taille crochue', description: 'Coupe en croissant qui laisse une plaie ouverte.', category: 'combat' },
      { id: 'hurlement_de_meute', name: 'Hurlement de meute', description: 'Excite la meute et épouvante les villageois.', category: 'instinct' },
    ],
  },
}

// ── Archétypes PNJ — attributs de départ + compétences de métier + outillage ──
export const NPC_ARCHETYPES: Record<string, {
  attributes: Stats
  skills: Omit<OsSkill, 'level'>[]
  equipment: OsEquipmentItem[]
}> = {
  forgeron: {
    attributes: { force: 14, agilite: 8, vitalite: 11, esprit: 6, intelligence: 8, chance: 6 },
    skills: [
      { id: 'forge', name: 'Forge', description: 'Chauffer, marteler et trembler le métal pour l’outillage du village.', category: 'métier' },
      { id: 'reparation', name: 'Réparation', description: 'Redresser et aiguiser armes et outils abîmés.', category: 'métier' },
    ],
    equipment: [
      { id: 'marteau_forgeron', name: 'Marteau de forgeron', slot: 'MAIN', tier: 'base' },
      { id: 'tablier_cuir', name: 'Tablier de cuir épais', slot: 'TORSO', tier: 'base' },
    ],
  },
  garde: {
    attributes: { force: 13, agilite: 10, vitalite: 13, esprit: 6, intelligence: 7, chance: 5 },
    skills: [
      { id: 'patrouille', name: 'Patrouille', description: 'Couvrir les chemins du village et repérer les menaces.', category: 'métier' },
      { id: 'maintien_ordre', name: 'Maintien de l’ordre', description: 'Interposer son corps entre la menace et les civils.', category: 'combat' },
    ],
    equipment: [
      { id: 'lance_exercice', name: 'Lance d’exercice', slot: 'WEAPON_MAIN', tier: 'base' },
      { id: 'burette_garde', name: 'Burette de la garde', slot: 'HEAD', tier: 'base' },
    ],
  },
  fermier: {
    attributes: { force: 11, agilite: 8, vitalite: 12, esprit: 7, intelligence: 6, chance: 7 },
    skills: [
      { id: 'moisson', name: 'Moisson', description: 'Couper, sécher et rentrer les récoltes à temps.', category: 'métier' },
      { id: 'elevage', name: 'Élevage', description: 'Soigner bêtes et volailles du village.', category: 'métier' },
    ],
    equipment: [
      { id: 'faucille', name: 'Faucille de moisson', slot: 'MAIN', tier: 'base' },
      { id: 'chapeau_paille', name: 'Chapeau de paille', slot: 'HEAD', tier: 'base' },
    ],
  },
  marchand: {
    attributes: { force: 8, agilite: 9, vitalite: 8, esprit: 10, intelligence: 12, chance: 13 },
    skills: [
      { id: 'commerce', name: 'Commerce', description: 'Acheter bas, vendre juste, tenir les comptes.', category: 'métier' },
      { id: 'negociation', name: 'Négociation', description: 'Convaincre, déduire, tirer un accord d’un marchandage.', category: 'métier' },
    ],
    equipment: [
      { id: 'balance_marchand', name: 'Balance de marchand', slot: 'MAIN', tier: 'base' },
      { id: 'sac_comptes', name: 'Sac des comptes', slot: 'BACK', tier: 'base' },
    ],
  },
  aubergiste: {
    attributes: { force: 9, agilite: 9, vitalite: 10, esprit: 11, intelligence: 9, chance: 8 },
    skills: [
      { id: 'cuisine', name: 'Cuisine', description: 'Faire un festin de ce que les récoltes donnent.', category: 'métier' },
      { id: 'accueil', name: 'Accueil', description: 'Rassurer, écouter, glisser les nouvelles des voyageurs.', category: 'métier' },
    ],
    equipment: [
      { id: 'louche_chaudron', name: 'Louche de chaudron', slot: 'MAIN', tier: 'base' },
      { id: 'serviette_hote', name: 'Serviette d’hôte', slot: 'BACK', tier: 'base' },
    ],
  },
  apothicaire: {
    attributes: { force: 7, agilite: 10, vitalite: 8, esprit: 13, intelligence: 13, chance: 8 },
    skills: [
      { id: 'herboristerie', name: 'Herboristerie', description: 'Reconnaître plantes, doses et préparations salutaires.', category: 'métier' },
      { id: 'premiers_soins', name: 'Premiers soins', description: 'Nettoyer, brider, panser une blessure vive.', category: 'métier' },
    ],
    equipment: [
      { id: 'herbier', name: 'Herbier annoté', slot: 'BACK', tier: 'base' },
      { id: 'pilier_pilon', name: 'Pilon à remèdes', slot: 'MAIN', tier: 'base' },
    ],
  },
  elder: {
    attributes: { force: 6, agilite: 6, vitalite: 9, esprit: 12, intelligence: 14, chance: 9 },
    skills: [
      { id: 'conseil', name: 'Conseil', description: 'Tirer l’expérience des années pour guider le village.', category: 'métier' },
      { id: 'memoire_village', name: 'Mémoire du village', description: 'Se souvenir des noms, des dettes et des pactes.', category: 'métier' },
    ],
    equipment: [
      { id: 'baton_ancien', name: 'Bâton d’ancien', slot: 'WEAPON_MAIN', tier: 'base' },
      { id: 'livre_registre', name: 'Registre du village', slot: 'BACK', tier: 'base' },
    ],
  },
  tisserand: {
    attributes: { force: 8, agilite: 12, vitalite: 8, esprit: 10, intelligence: 10, chance: 9 },
    skills: [
      { id: 'tissage', name: 'Tissage', description: 'Filer et tisser la laine des ateliers du village.', category: 'métier' },
      { id: 'couture', name: 'Couture', description: 'Réparer vêtements, capes et bannières.', category: 'métier' },
    ],
    equipment: [
      { id: 'fuseau', name: 'Fuseau de tisserand', slot: 'MAIN', tier: 'base' },
      { id: 'ciseaux_couture', name: 'Ciseaux de couture', slot: 'BACK', tier: 'base' },
    ],
  },
  ermite: {
    attributes: { force: 7, agilite: 9, vitalite: 8, esprit: 14, intelligence: 12, chance: 6 },
    skills: [
      { id: 'survie', name: 'Survie', description: 'Vivre de peu, loin des sentiers et des yeux.', category: 'métier' },
      { id: 'contemplation', name: 'Contemplation', description: 'Lire le temps, les nuages et les présages.', category: 'métier' },
    ],
    equipment: [
      { id: 'houlette', name: 'Houlette usée', slot: 'WEAPON_MAIN', tier: 'base' },
      { id: 'cape_ermitage', name: 'Cape d’ermitage', slot: 'BACK', tier: 'base' },
    ],
  },
  sans_metier: {
    attributes: { force: 9, agilite: 9, vitalite: 10, esprit: 8, intelligence: 8, chance: 8 },
    skills: [
      { id: 'bricolage', name: 'Bricolage', description: 'Se débrouiller : aider ici, porter là, toujours utile.', category: 'métier' },
    ],
    equipment: [
      { id: 'outils_passages', name: 'Outils de passage', slot: 'MAIN', tier: 'base' },
    ],
  },
}

// Variantes de monstres sauvages (préfixes du spawner) — modificateurs de départ
export const OS_MONSTER_VARIANTS: Record<string, {
  hpMult: number; attaqueMult: number; vitesseMult: number; attributeBonus: Partial<Stats>
}> = {
  'rôdeur': { hpMult: 1, attaqueMult: 1, vitesseMult: 1, attributeBonus: {} },
  'rôdeur écarlate': { hpMult: 1.3, attaqueMult: 1.2, vitesseMult: 1.05, attributeBonus: { force: 2, vitalite: 2 } },
  'rôdeur cendré': { hpMult: 1.15, attaqueMult: 1.3, vitesseMult: 1, attributeBonus: { force: 3, esprit: 1 } },
  'rôdeur venimeux': { hpMult: 1.1, attaqueMult: 1.1, vitesseMult: 1.1, attributeBonus: { agilite: 2, intelligence: 1 } },
  'rôdeur glacé': { hpMult: 1.25, attaqueMult: 1.15, vitesseMult: 0.9, attributeBonus: { vitalite: 3 } },
  'rôdeur spectral': { hpMult: 0.9, attaqueMult: 1.35, vitesseMult: 1.2, attributeBonus: { agilite: 3, esprit: 2, vitalite: -2 } },
}

function osSkills(defs: Omit<OsSkill, 'level'>[], extra?: Omit<OsSkill, 'level'>[]): OsSkill[] {
  return [...defs, ...(extra ?? [])].map((s) => ({ ...s, level: 1 })) // TOUTES au niveau 1
}

function sumAttributes(base: Stats, bonus: Partial<Stats>): Stats {
  return {
    force: base.force + (bonus.force ?? 0),
    agilite: base.agilite + (bonus.agilite ?? 0),
    vitalite: base.vitalite + (bonus.vitalite ?? 0),
    esprit: base.esprit + (bonus.esprit ?? 0),
    intelligence: base.intelligence + (bonus.intelligence ?? 0),
    chance: base.chance + (bonus.chance ?? 0),
  }
}

// ═══════════════════════════════════════════════════════════════
// Les trois NAISSANCES gérées par le moteur d'exploitation
// ═══════════════════════════════════════════════════════════════

/** Naissance d'un JOUEUR : niveau 1, compétences de classe niveau 1 + communes, équipement de base. */
export function createPlayerOs(raceId: string, classId: string): EntityOs | null {
  const cls = getClass(classId)
  if (!cls) return null
  const stats = computeStats(raceId, classId)
  const classSkills: Omit<OsSkill, 'level'>[] = cls.skills.map((s) => ({
    id: slug(s.name),
    name: s.name,
    description: s.description,
    category: 'combat',
  }))
  const equipment: OsEquipmentItem[] = cls.startingEquipment
    .map((id) => EQUIPMENT_CATALOG[id])
    .filter(Boolean)
    .map((item) => ({ id: item.id, name: item.name, slot: item.slot, tier: 'base' as const }))
  return {
    engine: 'entity-os',
    version: OS_VERSION,
    kind: 'player',
    archetype: cls.id,
    label: `${cls.name} (${raceId})`,
    bornAt: Date.now(),
    level: 1,
    attributes: {
      force: stats.force, agilite: stats.agilite, vitalite: stats.vitalite,
      esprit: stats.esprit, intelligence: stats.intelligence, chance: stats.chance,
    },
    derived: {
      maxHp: stats.maxHp, maxMp: stats.maxMp,
      attaque: stats.attaquePhysique, defense: stats.defense, vitesse: stats.vitesse,
    },
    skills: osSkills([...COMMON_THINKING, ...classSkills]), // toutes au niveau 1
    equipment,
  }
}

/** Naissance d'un PNJ : niveau 1, compétences du métier niveau 1 + communes, outillage de base. */
export function createNpcOs(profession: string | null, isGuard: boolean, hp = 60, race = 'humain'): EntityOs {
  const key = isGuard ? 'garde' : profession && NPC_ARCHETYPES[profession] ? profession : 'sans_metier'
  const def = NPC_ARCHETYPES[key] ?? NPC_ARCHETYPES.sans_metier
  const maxHp = isGuard ? Math.max(hp, 110) : hp
  return {
    engine: 'entity-os',
    version: OS_VERSION,
    kind: 'npc',
    archetype: key,
    label: isGuard ? 'Garde' : profession ? profession : 'sans métier',
    bornAt: Date.now(),
    level: 1,
    attributes: { ...def.attributes },
    derived: {
      maxHp,
      maxMp: 0,
      attaque: Math.round(4 + def.attributes.force * 1.2),
      defense: Math.round(2 + def.attributes.vitalite * 0.5),
      vitesse: 5,
    },
    skills: osSkills([...COMMON_THINKING, ...def.skills]), // toutes au niveau 1
    equipment: def.equipment,
  }
}

/** Naissance d'un MONSTRE : niveau 1, attributs d'archétype, compétences instinctives niveau 1, armes naturelles. */
export function createMonsterOs(
  typeId: string,
  variantLabel: string,
  derived: EntityOs['derived'],
  variantKey?: string,
): EntityOs {
  const arch = MONSTER_ARCHETYPES[typeId] ?? MONSTER_ARCHETYPES.rodeur
  const variant = variantKey ? OS_MONSTER_VARIANTS[variantKey] : undefined
  return {
    engine: 'entity-os',
    version: OS_VERSION,
    kind: 'monster',
    archetype: typeId,
    label: variantLabel,
    bornAt: Date.now(),
    level: 1,
    attributes: sumAttributes(arch.attributes, variant?.attributeBonus ?? {}),
    derived,
    skills: osSkills([...COMMON_BEAST, ...arch.skills]), // toutes au niveau 1
    equipment: [
      { id: 'armes_naturelles', name: 'Armes naturelles (griffes, crocs)', slot: 'NATURE', tier: 'base' },
    ],
  }
}

/** Garantie fondamentale de l'OS : une entité NAÎT toujours « tout à 1 ». */
export function assertBornAtLevelOne(os: EntityOs): boolean {
  if (os.level !== 1) return false
  if (os.engine !== 'entity-os') return false
  return os.skills.every((s) => s.level === 1) && os.equipment.every((e) => e.tier === 'base')
}

/** Liste des classes gérées par l'OS (toutes commencent au niveau 1). */
export function osPlayableClasses(): { id: string; name: string; skills: number }[] {
  return Object.values(CLASSES).map((c) => ({ id: c.id, name: c.name, skills: c.skills.length }))
}
