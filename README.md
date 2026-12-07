# NEXORIA — Monde ouvert 3D anime-fantasy (MMORPG / Action-RPG)

> Planète procédurale déterministe de 64 km × 64 km, construite par étages :
> tectonique → continents → climats → biomes → hydrologie → régions → terrains 3D
> → végétation → civilisations → ruines → grottes → donjons → **10 Suprêmes**.

![Carte du monde](WorldData/maps/world_map.png)


## MONDE PERSISTANT MULTIJOUEUR — Vertical Slice « Province de Solmère » ✅

Un monde 3D **réellement multijoueur et persistant** est jouable de bout en bout :
serveur de simulation autoritaire (15 Hz), 16 PNJ à **mort définitive**, bâtiments
destructibles/reconstructibles (7 états visibles), événements mondiaux (invasions),
donjon persistant, agents **Gen3ia**, contrôles PC + Android paysage.

```bash
# Serveur de simulation du monde (port 3003) :
cd mini-services/world-sim && bun run dev
# Tests complets du monde (51 assertions) :
bun scripts/test_world_sim.mjs
```

Parcours : connexion → personnage → village → « ⚔ Province de Solmère ».
Documentation complète : `Documentation/mmo/` (ARCHITECTURE, WORLD_SYSTEM,
NPC_SYSTEM, PERMADEATH_SYSTEM, BUILDING_SYSTEM, DESTRUCTION_SYSTEM,
RECONSTRUCTION_SYSTEM, DUNGEON_SYSTEM, MULTIPLAYER, ANDROID, GEN3IA_INTEGRATION,
DATABASE, ASSET_PIPELINE, OPTIMIZATION, TESTING, REALISATION_VERTICAL_SLICE).

---

## Lancer le jeu (jeu web jouable, 2 terminaux)

Prérequis : [Node.js](https://nodejs.org) + [Bun](https://bun.sh), Python 3 (optionnel : génération du monde).

```bash
# 1) Installation (une fois) :
bun install
bunx prisma db push          # crée la base SQLite prisma/db/nexoria.db

# 2) Terminal A — serveur de jeu web (port 3000) :
bun run dev                  # → http://localhost:3000

# 3) Terminal B — serveur de simulation du monde (port 3003) :
cd mini-services/world-sim && bun run dev
```

Puis ouvrez **http://localhost:3000** : créer un compte → créer son héros
(race, apparence 3D, classe) → village d'assignation → « ⚔ Province de Solmère »
(monde MMO persistant). Sans le terminal B, tout le jeu solo (arènes, Suprêmes)
fonctionne ; la Province affiche « hors ligne » jusqu'au démarrage du sim.

La base est **ignorée par git** : au premier boot, le world-sim sème le monde
automatiquement (16 PNJ, 25 bâtiments, donjon, jour 1 — 08:00). Pour remettre
le monde à neuf : `bun scripts/reset_dev_world.ts`.

Tests :
```bash
bun scripts/test_world_sim.mjs       # monde persistant — 94 assertions
python3 scripts/test_arenas_api.py   # arènes & anti-triche — 40 assertions (jeu web lancé)
```

## OS INTELLIGENT — invention illimitée, classification, évolution, unicité totale

**`src/lib/game/os-intelligence.ts`** : le système d'exploitation devient intelligent et prend le contrôle total des compétences du jeu.

- **Invention en illimité** : génération combinatoire déterministe (16 essences × 14 formes × 12 qualificatifs, biaisée par la saveur de classe) — un espace de plus de 5 000 compétences de base, extensible à volonté par les pools. L'**OS-directeur** tourne en continu (toutes les 75 s) et enrichit le stock du monde de nouvelles compétences inventées (`[os-directeur] … inventée(s)`).
- **Classification automatique** : chaque compétence reçoit une catégorie (combat / magie / commune) et un **rang F→S** calculé d'un score de puissance 0-99.
- **Évolution** : rang effectif rehaussé par la maîtrise (`effectiveRank`), montée par points (n1→n5) et **évolution directe pilotée par l'OS** (`os_evolve` — l'OS fait lui-même progresser la compétence la plus faible d'un héros).
- **Unicité TOTALE entre joueurs** : chaque héros reçoit 5 compétences inventées POUR LUI (2 de survie + 3 de saveur de classe) — le registre persistant `OsSkill` (table Prisma, identité mondiale `sk_<hash>` en clé primaire + propriétaire exclusif) garantit qu'**aucun identifiant ni nom ne peut être partagé par deux joueurs**. Vérifié à l'attribution (re-tirage automatique des collisions) et audité en continu (`os_skills` : `duplicateNames: 0`, `uniqueGuarantee: true`). Le registre survit aux redémarrages.
- **Contrôle total (commandes GM)** : `os_invent {n}` (inventer des compétences classées), `os_skills` (audit d'unicité + statistiques), `os_gift` (l'OS offre une compétence unique de son stock au héros — propriété exclusive, à vie), `os_evolve` (évolution directe par l'OS), `os_dump` étendu (registre + couverture).
- **Fiche OS en jeu** (touche **F**) : section « COMPÉTENCES UNIQUES — inventées par l'OS pour vous », badges de rang colorés (F gris → S rouge), note « Aucun autre joueur au monde ne possède ces compétences ».

## Système d'exploitation évolutif du monde (Entity OS) — moteur central

**`src/lib/game/entity-os.ts`** est désormais LE moteur qui crée le monde en continu. Toute entité de NEXORIA — monstre, PNJ ou joueur — naît par ses trois fonctions de naissance (`createMonsterOs`, `createNpcOs`, `createPlayerOs`) :

- **Tout démarre au niveau 1** : aucune entité pré-faite ; le niveau supérieur s'acquiert ensuite (évolution).
- **Attributs de départ** (force, agilité, vitalité, esprit, intelligence, chance) + capacités dérivées (PV, mana, attaque, défense, vitesse) générés par l'OS — les stats des monstres sont désormais ISSUES de leur fiche, plus des constantes dispersées.
- **Compétences de base — TOUTES au niveau 1** : communes (Endurance, Perception) + de classe (3 par classe de joueur) + de métier (forgeron, garde, fermier, marchand, aubergiste, apothicaire, ancien, tisserand, ermite) + instinctives (Morsure, Rugissement, Instinct de chasse…).
- **Équipement de base** : équipement de départ de la classe (joueurs), outillage d'archétype (PNJ), armes naturelles (monstres) — tout de tier « base ».
- **Monde en continu** : le spawner de monstres sauvages, les raiders d'invasion, les nouveau-venus remplaçant un défunt, et la création de héros passent tous par l'OS (naissances journalisées `[os] naissance…`). Les fiches survivent aux redémarrages (`Npc.osJson`, `MonsterState.osJson`, `Character.skillsJson`) ; les PNJ antérieurs au moteur sont rétro-générés au chargement.
- **Évolution des compétences** : chaque niveau accorde 2 points de compétence — un point fait passer une compétence de base du niveau N au N+1 (max 5), en plus des améliorations de PV/MP/attaque/défense.
- **Fiche OS en jeu** (touche **F** en Province) : archétype, niveau de naissance, attributs, capacités dérivées, compétences avec leurs niveaux et boutons d'évolution, équipement de base, version du moteur.
- **Inspection** : commande GM `os_dump` (couverture des fiches, invariant « né niveau 1 », compétences toutes à n1) — vérifiée par la suite de tests.

## Systèmes de jeu (mise à jour « Quêtes, monstres & progression »)

Tous serveur-autoritaires, couverts par la suite `test_world_sim.mjs` (70 assertions) :

| Système | Fonctionnement |
|---|---|
| **Quêtes à rangs F→S** | Tableau des quêtes (touche **J**) — rangs F, E, D, C, B, A, S : plus le rang est élevé, plus la quête est difficile et récompensée. Chaque quête a des **conditions d'activation** (niveau minimal par rang, donneur vivant, situation toujours réelle) et des **conditions de fin** explicites (hunt: abattages · gather: dépôt au chantier/remise au PNJ · visit: zone atteinte · defend: invasion repoussée). |
| **Quêtes aléatoires par situation des PNJ** | Le monde scanne sa situation toutes les 12 s : PNJ blessé → quête de soins (D), bâtiment en ruine → matériaux (C), invasion → défense (A), monstre aux portes → chasse (D), mort définitive → vengeance pour la famille (B), monstre ÉVOLUÉ → chasse d'élite (S), patrouilles/livraisons (F/E). Les PNJ proposent aussi leurs offres en dialogue (E). |
| **Récompenses de quête** | Or, XP, objets (potions), effet bénéfique et **prospérité du village** selon le rang — annoncées par le Héraut. |
| **Effets (buffs/débuffs)** | Poison, saignement, brûlure, gel, faiblesse, bénédiction, banquet, inspiration : dégâts/régénération périodiques, modificateurs de stats, expiration — icônes affichées sous les barres. Les monstres à affinité infligent leurs effets à leurs victimes. |
| **Monstres aléatoires** | Un spawner crée périodiquement des variantes sauvages (Écarlate, Cendré, Venimeux, Glacé, Spectral…) hors des habitations, avec plafond de population. |
| **Évolution des monstres** | Kills ≥ 20 (joueurs + PNJ) ET (coup fatal reçu OU danger réel ≤ 15 % PV) → le monstre ÉVOLUE au lieu de mourir : **toutes ses capacités +30 %**, apparence modifiée (silhouette, teinte, cornes, aura), annoncée à toute la province. Kills et stade persistent au redémarrage. |
| **Remplacement des PNJ** | La mort définitive reste irréversible, mais après 2 jours en jeu un **nouveau venu** arrive et reprend le métier (et la maison) du défunt — le village ne meurt jamais de sa population. Le rendez-vous survit au redémarrage. |
| **Mise à niveau des compétences** | Chaque niveau accorde 2 points (touche **C**) : +10 PV max, +8 mana max, +2 attaque, +1 défense par point — permanents et persistés. |
| **Perso personnalisé** | Créateur complet (visage 10 paramètres, cheveux, corps, marques, options raciales) + **teinte de vêtements** et **teinte de l'arme de départ** (6 palettes), validées serveur. |

## Démarrage rapide (génération procédurale du monde)

```bash
# Tout générer (≈ 3-6 min) :
python3 -m Gen3ia full

# Ou étage par étage :
python3 -m Gen3ia world        # planète, tectonique, continents, montagnes
python3 -m Gen3ia hydro        # fleuves, rivières, lacs, incision
python3 -m Gen3ia climate      # température, humidité, biomes
python3 -m Gen3ia regions      # 256 régions + bases de données
python3 -m Gen3ia terrain      # heightmaps 3D + érosion par région
python3 -m Gen3ia vegetation   # forêts et végétation
python3 -m Gen3ia settlements  # villages, villes, routes (A*)
python3 -m Gen3ia mysteries    # ruines, grottes, donjons
python3 -m Gen3ia supremes     # territoires des 10 Suprêmes
python3 -m Gen3ia poi          # points d'intérêt et secrets
python3 -m Gen3ia weather      # météo, saisons, cycle jour/nuit
python3 -m Gen3ia maps         # cartes PNG (biomes, relief, politique...)
python3 -m Gen3ia meshes       # meshes OBJ (région de départ, 3 LOD)
python3 -m Gen3ia validate     # validation automatique + autocorrection
python3 -m Gen3ia docs         # documentation complète générée
```

## Structure

```
NEXORIA/
├── Gen3ia/               ← moteur de génération procédurale (Python/NumPy)
├── Game/                 ← runtime Unity C# (streaming, LOD, météo, jour/nuit)
├── ProceduralGeneration/ ← composants procéduraux runtime Unity
├── Backend/              ← architecture serveur MMO + prototype
├── WorldData/            ← LE MONDE GÉNÉRÉ (JSON, PNG16, RAW, OBJ, cartes)
├── Documentation/        ← bases de données du monde (générées) + architecture
└── Tools/                ← utilitaires
```

## Caractéristiques techniques

| Élément | Valeur |
|---|---|
| Seed mondiale | `0x4E455852` ("NEXR" en ASCII) — génération 100 % déterministe |
| Étendue jouable | 65 536 m × 65 536 m (Océan Primordial en bordure) |
| Régions | 256 (grille 16×16 de 4 096 m) |
| Chunks | 65 536 (grille 256×256 de 256 m) — streaming par proximité |
| Heightmaps | PNG 16 bits + RAW Unity (Unity Import Raw compatible) |
| Coordinate system | X=Est, Y=Altitude, Z=Nord, origine au centre, unités mètres |
| Cibles | PC + Android (profils LOW/MEDIUM/HIGH/ULTRA) |

## Documentation

Voir `Documentation/` : vision du monde, carte, coordonnées, bases de données
(régions, biomes, POI, donjons, grottes, montagnes, ruines), architecture
technique, pipeline 3D, roadmap honnête de ce qui est généré vs à produire.
