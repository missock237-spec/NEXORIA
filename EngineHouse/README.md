# Nexoria Engine House

Moteur maison C++20 minimal, conçu pour séparer le serveur headless léger du client aventure 3D.

## Objectif

Construire progressivement un jeu d’aventure réaliste, évolutif et compilable sans Unity :

- `nexoria_engine` : boucle fixe, état monde, joueurs et coordonnées de chunks ;
- commandes joueur validées côté simulation, marche/course, gravité et collision avec le sol ;
- `nexoria_server` : exécution headless pour VPS avec faible consommation mémoire ;
- `nexoria_world_compiler` : validation/compilation des données procédurales ;
- `nexoria_client_scene` : scène client indépendante avec caméra logique et chunks visibles ;
- `nexoria_client` : cible de vérification du client avant l’ajout du renderer 3D.

## Compilation locale

```bash
cmake -S EngineHouse -B build/engine -DCMAKE_BUILD_TYPE=Release
cmake --build build/engine --parallel
ctest --test-dir build/engine --output-on-failure
./build/engine/nexoria_world_compiler WorldData
```

Le renderer 3D, l’audio, les contrôles graphiques, les collisions avancées et le réseau sont volontairement des modules suivants. Le serveur headless ne dépend d’aucun SDK graphique et reste donc adapté à un petit VPS.

## Scène client préparatoire

Avec `-DNEXORIA_BUILD_CLIENT=ON`, le client construit une scène logique autour du premier joueur :

- caméra troisième personne avec position et cible ;
- rayon de chunks actifs configurable ;
- niveaux de détail 0/1/2 selon la distance ;
- validation automatique par le test CTest `client_smoke`.

Cette couche ne dessine pas encore de pixels. Elle constitue l’interface entre la simulation et le futur backend OpenGL/Vulkan ou Android.

Le cœur accepte maintenant un `PlayerCommand` par joueur (`move_x`, `move_z`, `sprint`). Les entrées sont normalisées et appliquées à 30 Hz avec vitesse de marche/course, gravité et maintien au-dessus du sol.
