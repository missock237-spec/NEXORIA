# Nexoria Engine House

Moteur maison C++20 minimal, conçu pour séparer le serveur headless léger du client aventure 3D.

## Objectif

Construire progressivement un jeu d’aventure réaliste, évolutif et compilable sans Unity :

- `nexoria_engine` : boucle fixe, état monde, joueurs et coordonnées de chunks ;
- `nexoria_server` : exécution headless pour VPS avec faible consommation mémoire ;
- `nexoria_world_compiler` : validation/compilation des données procédurales ;
- `nexoria_client` : cible de vérification du cœur avant l’ajout du renderer 3D.

## Compilation locale

```bash
cmake -S EngineHouse -B build/engine -DCMAKE_BUILD_TYPE=Release
cmake --build build/engine --parallel
ctest --test-dir build/engine --output-on-failure
./build/engine/nexoria_world_compiler WorldData
```

Le renderer 3D, l’audio, les contrôles graphiques, les collisions avancées et le réseau sont volontairement des modules suivants. Le serveur headless ne dépend d’aucun SDK graphique et reste donc adapté à un petit VPS.
