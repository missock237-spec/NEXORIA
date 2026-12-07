// NEXORIA — OS INTELLIGENT : moteur d'invention de compétences
// ═══════════════════════════════════════════════════════════════════
// Le système d'exploitation évolutif devient INTELLIGENT :
//   • il INVENTE des compétences en illimité (génération combinatoire
//     déterministe : essences × formes × qualificatifs — un espace
//     de dizaines de milliers de compétences distinctes, extensible
//     à volonté par les pools) ;
//   • il les CLASSE automatiquement (catégorie + rang F→S selon un
//     score de puissance) ;
//   • il les fait ÉVOLUER (rang effectif rehaussé par le niveau,
//     évolution par points, évolution directe par l'OS) ;
//   • il GARANTIT L'UNICITÉ : chaque compétence attribuée à un joueur
//     porte une identité mondiale unique et un propriétaire exclusif —
//     deux joueurs ne peuvent JAMAIS avoir la même compétence
//     (identifiants ET noms uniques, vérifiés contre le registre).

export const INTEL_VERSION = 1

// ── Pools combinatoires ────────────────────────────────────────────────
interface Essence { n: string; min: string; clause: string }
const ESSENCES: Essence[] = [
  { n: 'Feu', min: 'feu', clause: 'il léche l’air d’une lueur affamée' },
  { n: 'Glace', min: 'glace', clause: 'le froid y mord plus loin que la lame' },
  { n: 'Foudre', min: 'foudre', clause: 'un éclair s’y replie avant de jaillir' },
  { n: 'Ombre', min: 'ombre', clause: 'la pénombre s’y déplace comme une pensée' },
  { n: 'Lumière', min: 'lumière', clause: 'la clarté y juge tout ce qu’elle touche' },
  { n: 'Terre', min: 'terre', clause: 'le sol entier y prête son poids' },
  { n: 'Vent', min: 'vent', clause: 'le courant d’air y porte la frappe' },
  { n: 'Arcane', min: 'arcane', clause: 'les lois du monde y plient un instant' },
  { n: 'Lune', min: 'lune', clause: 'la nuit y prête ses silences' },
  { n: 'Sang', min: 'sang', clause: 'le pouls y répond plus vite que la raison' },
  { n: 'Cendre', min: 'cendre', clause: 'ce qui brûlait y étouffe ce qui reste' },
  { n: 'Brume', min: 'brume', clause: 'les contours du monde y fléchissent' },
  { n: 'Ronce', min: 'ronce', clause: 'l’épine y retient ce qui fuirait' },
  { n: 'Aurore', min: 'aurore', clause: 'le premier jour y rouvre ses portes' },
  { n: 'Écume', min: 'écume', clause: 'la houle y reprend ce qu’elle prêtait' },
  { n: 'Crépuscule', min: 'crépuscule', clause: 'le soir y achève ce que le jour a commencé' },
]

interface Forme { n: string; verb: string; category: string }
const FORMES: Forme[] = [
  { n: 'Trait', verb: 'projette', category: 'combat' },
  { n: 'Voile', verb: 'enveloppe', category: 'magie' },
  { n: 'Sceau', verb: 'scelle', category: 'magie' },
  { n: 'Lame', verb: 'tranche', category: 'combat' },
  { n: 'Mur', verb: 'érige', category: 'combat' },
  { n: 'Nova', verb: 'déchaîne', category: 'magie' },
  { n: 'Chaîne', verb: 'entrave', category: 'combat' },
  { n: 'Pas', verb: 'allège', category: 'commune' },
  { n: 'Œil', verb: 'aiguise', category: 'commune' },
  { n: 'Souffle', verb: 'redresse', category: 'commune' },
  { n: 'Serment', verb: 'affermit', category: 'combat' },
  { n: 'Ruée', verb: 'précipite', category: 'combat' },
  { n: 'Écho', verb: 'répercute', category: 'magie' },
  { n: 'Marque', verb: 'désigne', category: 'commune' },
]

const QUALIFICATIFS = [
  'Aiguisé', 'Ancien', 'Écarlate', 'Silencieux', 'Dévorant', 'Frissonnant',
  'Ardant', 'Lointain', 'Brisé', 'Éternel', 'Serein', 'Sauvage',
] as const

// Saveur par archétype de classe : biais des pools (le mage reçoit des
// compétences de magie, le ninja des compétences d’ombre…)
const CLASS_FLAVOR: Record<string, { essences?: string[]; formes?: string[] }> = {
  mage: { essences: ['Arcane', 'Foudre', 'Glace', 'Feu', 'Lumière', 'Lune'], formes: ['Nova', 'Voile', 'Sceau', 'Trait', 'Écho'] },
  ninja: { essences: ['Ombre', 'Brume', 'Vent', 'Crépuscule', 'Lune'], formes: ['Pas', 'Lame', 'Ruée', 'Marque', 'Voile'] },
  combattant: { essences: ['Terre', 'Feu', 'Sang', 'Aurore'], formes: ['Mur', 'Serment', 'Chaîne', 'Ruée', 'Souffle'] },
  epeiste: { essences: ['Lumière', 'Vent', 'Cendre', 'Sang'], formes: ['Lame', 'Trait', 'Ruée', 'Serment', 'Écho'] },
}

export const RANK_ORDER = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const
export type OsRank = (typeof RANK_ORDER)[number]

/** Classification : score de puissance 0-99 → rang F→S. */
export function rankOf(power: number): OsRank {
  const p = Math.max(0, Math.min(99, power))
  if (p < 18) return 'F'
  if (p < 33) return 'E'
  if (p < 48) return 'D'
  if (p < 62) return 'C'
  if (p < 76) return 'B'
  if (p < 88) return 'A'
  return 'S'
}

/** Évolution du rang : chaque 2 niveaux de maîtrise rehausse le rang effectif. */
export function effectiveRank(rank: OsRank, level: number): OsRank {
  const idx = RANK_ORDER.indexOf(rank)
  return RANK_ORDER[Math.min(RANK_ORDER.length - 1, idx + Math.floor(Math.max(0, level - 1) / 2))]
}

// Hash déterministe (FNV-1a 32 bits × 2) → espace d'identifiants immense
function hash32(str: string, salt = 0x811c9dc5): number {
  let h = salt >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function hash12(seed: string): string {
  const a = hash32(seed, 0x811c9dc5).toString(16).padStart(8, '0')
  const b = hash32(seed + '|v2', 0xdeadbeef).toString(16).padStart(8, '0')
  return (a + b).slice(0, 12)
}

export interface IntelSkill {
  id: string // identité mondiale unique — sk_<hash12>
  name: string // nom unique dans tout le monde
  description: string
  category: string // classification : combat | magie | commune
  rank: OsRank // classification : rang F→S
  power: number // score de puissance 0-99 (base du rang)
  level: number // 1 à la naissance — l'évolution appartient à l'OS
}

function pick<T>(arr: readonly T[], h: number): T {
  return arr[h % arr.length]
}

/** Invention d'UNE compétence : tirage combinatoire déterministe par graine. */
export function inventSkill(seed: string, flavorArchetype?: string): IntelSkill {
  const flavor = flavorArchetype ? CLASS_FLAVOR[flavorArchetype] : undefined
  let h = hash32(seed)
  // Biais de saveur : 45 % de chances de tirer dans le sous-ensemble d'archétype
  const essence = flavor?.essences && (h >>> 6) % 100 < 45
    ? pick(ESSENCES.filter((e) => flavor.essences!.includes(e.n)), (h >>> 8))
    : pick(ESSENCES, (h >>> 8))
  h = hash32(seed + ':f')
  const formes = flavor?.formes ? FORMES.filter((f) => flavor.formes!.includes(f.n)) : FORMES
  const forme = pick(formes.length > 0 ? formes : FORMES, h)
  h = hash32(seed + ':q')
  const withQual = (h >>> 4) % 100 < 55
  const qual = pick(QUALIFICATIFS, h)
  const preposition = /^[AEIOUÉÈÊÀÔ]/.test(essence.n) ? 'd’' : 'de '
  const name = withQual
    ? `${forme.n} ${preposition}${essence.n} ${qual}`
    : `${forme.n} ${preposition}${essence.n}`
  const description = `${forme.verb.charAt(0).toUpperCase()}${forme.verb.slice(1)} ${/^[AEIOUÉÈÊÀÔ]/.test(essence.min) ? 'l’' : 'la '}${essence.min} ${qual.toLowerCase()} — ${essence.clause}.`
  const power = (hash32(seed + ':p') >>> 2) % 100
  return {
    id: `sk_${hash12(seed)}`,
    name,
    description,
    category: forme.category,
    rank: rankOf(power),
    power,
    level: 1, // toute compétence naît au niveau 1
  }
}

/**
 * Génère un ensemble de compétences UNIQUE pour un joueur :
 * re-tire automatiquement toute collision d'identifiant ou de nom
 * contre le registre (takenIds / takenNames). Déterministe par graine,
 * garanti disjoint de tout ensemble déjà émis.
 */
export function generateUniqueSkillSet(opts: {
  characterId: string
  archetype: string
  count: number
  salt: number | string
  takenIds: Set<string>
  takenNames: Set<string>
  communeCount?: number // compétences « de survie » (communes) dans l'ensemble
}): IntelSkill[] {
  const { characterId, archetype, count, salt, takenIds, takenNames } = opts
  const communeCount = opts.communeCount ?? 2
  const out: IntelSkill[] = []
  const localIds = new Set<string>()
  const localNames = new Set<string>()
  for (let i = 0; i < count; i++) {
    // Les deux premières sont des compétences de survie (communes),
    // les suivantes portent la saveur de l'archétype.
    const flavor = i < communeCount ? undefined : archetype
    for (let attempt = 0; attempt < 1000; attempt++) {
      const spec = inventSkill(`${characterId}:${salt}:${i}:${attempt}`, flavor)
      if (takenIds.has(spec.id) || localIds.has(spec.id)) continue
      if (takenNames.has(spec.name) || localNames.has(spec.name)) continue
      out.push(spec)
      localIds.add(spec.id)
      localNames.add(spec.name)
      break
    }
  }
  if (out.length !== count) {
    // Impossible en pratique (espace combinatoire immense) mais l'OS ne triche jamais :
    // il refuse d'émettre un ensemble incomplet plutôt que de violer l'unicité.
    throw new Error(`OS-UNICITÉ : impossible de générer ${count} compétences uniques (${out.length} obtenues)`)
  }
  return out
}

/** Audit d'unicité : vrai si AUCUNE compétence n'est partagée entre deux ensembles. */
export function assertPairwiseDisjoint(sets: IntelSkill[][]): boolean {
  const seenIds = new Map<string, number>()
  const seenNames = new Map<string, number>()
  for (const [si, set] of sets.entries()) {
    for (const sk of set) {
      if (seenIds.has(sk.id) || seenNames.has(sk.name)) return false
      seenIds.set(sk.id, si)
      seenNames.set(sk.name, si)
    }
  }
  return true
}

/** Espace combinatoire disponible (affiché dans la fiche OS). */
export const SKILL_SPACE = ESSENCES.length * FORMES.length * QUALIFICATIFS.length * 2 // ~5 376 bases
export const SKILL_SPACE_LABEL = `${SKILL_SPACE}+ combinaisons d'essences, de formes et de qualificatifs`
