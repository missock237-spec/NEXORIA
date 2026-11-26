# Rapport — migration vers un moteur maison

## Étape livrée

Cette première étape ajoute un cœur C++20 indépendant de Unity et du navigateur. Il contient une boucle de simulation fixe à 30 Hz, les coordonnées de chunks, un état minimal de joueur, un serveur headless et un outil de validation de `WorldData`.

## Pourquoi cette architecture

Le serveur MMO ne doit pas charger de renderer, de textures ou de SDK graphique. Il peut donc fonctionner sur un petit VPS. Le client aventure 3D sera un binaire séparé, avec rendu et assets côté joueur.

## Ce qui est réellement compilable maintenant

- moteur core C++20 ;
- serveur headless ;
- world compiler ;
- client console de smoke test ;
- scène client logique avec caméra et chunks visibles ;
- commandes joueur, marche/course, gravité et collision simple avec le sol ;
- image Docker de serveur ;
- CI Linux GitHub Actions.

## Ce qui reste à construire

Le renderer 3D réaliste n’est pas encore implémenté. La scène client préparatoire calcule déjà la caméra et les chunks visibles, mais ne dessine pas encore de pixels. Les prochaines briques sont : backend fenêtre/input, renderer OpenGL/Vulkan, terrain streaming basé sur les RAW16 existants, collisions, animation, audio, interface et export Android. Il faut les ajouter progressivement afin de garder une compilation simple et un serveur léger.
