# NEXORIA — Unity Adventure Edition

Cette cible Unity remplace progressivement le client navigateur par une aventure 3D hors ligne, basée sur la région de départ de Nexoria.

## Ouvrir et jouer

1. Installer Unity **2022.3 LTS**.
2. Ouvrir le dossier `UnityProject/` dans Unity Hub.
3. Ouvrir `Assets/Scenes/Adventure.unity`.
4. Appuyer sur **Play**.

Le bootstrap crée une scène aventure jouable avec déplacement clavier/manette, caméra troisième personne, cycle jour/nuit, streaming de terrain et objectifs de découverte. Le dossier `WorldData/` à la racine est utilisé dans l’éditeur ; un hook de build le copie automatiquement vers `StreamingAssets`.

La version Unity est actuellement une migration jouable de la verticale slice, pas encore l’export final PC/Android ni le MMO mondial complet.
