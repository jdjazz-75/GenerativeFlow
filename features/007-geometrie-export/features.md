# Feature 007 — Géométrie finale et export

Contexte commun : `features/000-general/features.md`

## Objet

- Transformer le nuage de voxels en une pièce lisse, imprimable, avec des perçages exacts
- La récupérer dans le slicer, ou dans Fusion

Cette feature termine la première version utilisable : du STEP de Fusion à la pièce imprimée.

## Géométrie finale

Point d'accès : étape Résultat, préparation automatique à la fin d'une optimisation

Champs :
- Lissage : faible, moyen (par défaut), fort

Règles :
- Les surfaces libres sont lissées ; les zones conservées gardent leurs cotes d'origine
- La forme ne sort jamais du volume de départ
- Les perçages sont entièrement dégagés, et leur paroi est pleine
- Les morceaux détachés sont retirés, avec indication de leur nombre et de leur masse
- Si une zone conservée se retrouve isolée du reste, un avertissement l'indique et l'export est bloqué
- Affichage : masse (g), volume (cm³), gain par rapport à la pièce pleine, nombre de triangles

## Export

Point d'accès : étape Export

| Format | Destination | Contenu |
|---|---|---|
| **3MF** (par défaut) | Slicer | Maillage complet, unité mm incluse, nom de la pièce |
| **STL** | Slicer ancien | Maillage complet, binaire |
| **STEP allégé** | Fusion | Solide à facettes, simplifié |

Champs du STEP allégé :
- Nombre de facettes : 2 000, 5 000 (par défaut), 10 000
- Écart maximal avec la forme d'origine, affiché en mm
- Taille de fichier estimée

Règles :
- Nom proposé : projet, étude, matière et masse (`Equerre_Etude1_PLA_42g.3mf`)
- Le fichier est enregistré dans le dossier `exports` du projet, et un bouton ouvre ce dossier
- Bouton « Ouvrir dans le slicer » : ouvre le 3MF avec le logiciel associé dans Windows
- Texte d'aide pour le STEP : ce qu'on peut en faire dans Fusion, et pourquoi il est à facettes
- Avant d'écrire un fichier, contrôle automatique : étanche, un seul morceau, orienté vers l'extérieur, volume cohérent
- Si le contrôle échoue, rien n'est écrit et la cause est expliquée

## Critères d'acceptation

- Perçage M5 : diamètre exact à la tolérance d'affichage près (0,05 mm), aucun résidu de matière à l'intérieur
- Le 3MF et le STL s'ouvrent dans le slicer sans message de réparation, à la bonne échelle
- Le STEP de 5 000 facettes s'ouvre dans Fusion comme un solide, avec un volume à moins de 1 % de celui du maillage
- Écriture : moins de 5 s pour 3MF et STL, moins de 15 s pour un STEP de 5 000 facettes
- Parcours complet, du STEP de Fusion au 3MF, réalisable sans documentation

## Hors périmètre

- STEP à surfaces lisses (NURBS)
- Supports d'impression et découpe en couches
