# Feature 005 — Moteur de calcul et analyse statique

Contexte commun : `features/000-general/features.md`

## Objet

- Construire le moteur de calcul, et le prouver sur des cas dont on connaît la réponse
- Donner tout de suite un résultat utile : voir comment la pièce **pleine** se déforme et où elle travaille

Cette feature vient avant l'optimisation : une optimisation bâtie sur un calcul faux donne une forme fausse.

## Analyse de la pièce pleine

Point d'accès : étape Calcul, bouton « Analyser la pièce pleine »

Règles :
- Lancement possible seulement si la liste de contrôle de l'étude n'a plus d'erreur
- Progression visible et annulation possible à tout moment
- L'utilisateur continue de tourner autour de la pièce pendant le calcul
- Une analyse terminée est enregistrée dans le projet, et marquée « périmée » si l'étude change

## Résultats affichés

Champs, pour chaque cas de charge :
- Déplacement maximal (mm)
- Contrainte maximale (MPa) et son emplacement
- Masse de la pièce pleine (g)

Règles :
- Carte de couleurs sur la pièce : déplacement ou contrainte, avec une légende graduée
- Déformée amplifiée, avec réglage du facteur et animation facultative
- Sonde : cliquer un point donne la valeur à cet endroit
- L'échelle de couleurs reste lisible pour un daltonien
- Les pics de contrainte au bord des fixations sont signalés comme peu fiables

## Justesse du calcul

Règles :
- Une suite de cas de référence accompagne le moteur : poutre encastrée, barre en traction, plaque percée
- La page « À propos » indique la date et le résultat de la dernière vérification
- Un calcul qui ne converge pas est annoncé comme un échec, avec la cause probable (pièce mal fixée, matière trop fine pour la qualité choisie)

## Finesse du calcul

Règles :
- La taille des voxels découle d'un nombre de voxels visé et des dimensions de la pièce
- Si une zone conservée ou une paroi fait moins de 2 voxels, un avertissement propose une qualité plus fine

## Critères d'acceptation

- Poutre encastrée : flèche à moins de 5 % de la théorie
- Barre en traction : allongement à moins de 2 % de la théorie
- Somme des réactions égale à la somme des efforts, à 0,1 % près
- Une pièce de 100 000 voxels est analysée en moins de 30 s
- Doubler l'effort double le déplacement

## Hors périmètre

- Optimisation de forme (feature 006)
- Coefficient de sécurité (feature 008)
- Matière différente selon la direction d'impression (feature 009)
