# Étude technique

Ce qu'il faut pour réaliser GenerativeFlow, ce qui a été vérifié, et ce qui reste incertain.
Mesures faites le 29 décembre 2026 sur le PC cible : Ryzen AI 7 350 (8 cœurs), 32 Go de RAM, Windows 11, Python 3.13.

## Conclusion

Le projet est réalisable avec des bibliothèques libres, installées nativement sous Windows, sans Docker ni carte graphique dédiée.
Un prototype a parcouru toute la chaîne sur une pièce de test : lecture du STEP, choix des perçages, optimisation sous deux cas de charge, perçages exacts, export 3MF, STL et STEP.

![Forme obtenue par le prototype](images/prototype-equerre.png)

*Bloc de 80 × 40 × 60 mm, 15 % de masse conservée, fixé par deux perçages, chargé à 100 N vers le bas et 40 N de côté.*

## Le format STEP est-il le bon choix ?

**Oui en entrée. En sortie, le 3MF est meilleur pour imprimer, et le STEP reste utile pour revenir dans Fusion.**

| Sens | Format | Pourquoi |
|---|---|---|
| Fusion vers GenerativeFlow | **STEP** | Garde les vraies faces : un perçage reste un cylindre avec son diamètre, qu'on sélectionne d'un clic. Un STL ne contient que des triangles. |
| GenerativeFlow vers slicer | **3MF** | Contient l'unité et le nom de la pièce, fichier compact. Le STL reste proposé pour les slicers anciens. |
| GenerativeFlow vers Fusion | **STEP allégé** | S'ouvre comme un solide, mais à facettes : une forme organique n'a pas de surfaces simples. |

La version personnelle de Fusion [conserve l'export STEP](https://www.autodesk.com/products/fusion-360/blog/changes-to-fusion-360-for-personal-use/).

Le STEP de sortie grossit vite, d'où la limite proposée de 5 000 facettes :

| Facettes | Taille du STEP | Temps d'écriture |
|---|---|---|
| 5 000 | 12,6 Mo | environ 6 s |
| 20 000 | 52 Mo | environ 17 s |

Un STEP à surfaces lisses, comme celui du vrai Generative Design, demande une reconstruction en surfaces NURBS. Aucun outil libre ne le fait de façon fiable. C'est une piste expérimentale pour plus tard.

## Briques nécessaires

| Besoin | Choix | Alternatives écartées |
|---|---|---|
| Lire et écrire le STEP | **build123d** (noyau OpenCASCADE) | FreeCAD : lourd à embarquer |
| Calcul de structure | **Solveur interne** : éléments cubiques, multigrille, NumPy et Numba | FEniCSx : pas de paquet Windows. CalculiX : programme externe, demande un maillage à chaque étape |
| Optimisation | **SIMP**, méthode classique et bien documentée | [PyTopo3D](https://arxiv.org/abs/2504.05604) et [pyMOTO](https://pymoto.readthedocs.io/) : utiles comme références, moins adaptés à nos zones, efforts et suivi en direct |
| Maillage de calcul | **Grille de voxels** | gmsh : maillage plus fin aux bords, mais plus lent, et licence GPL |
| Passage des voxels à la surface | **scikit-image**, **trimesh** | |
| Perçages exacts, zones conservées et interdites | **manifold3d** (opérations booléennes sur maillages) | OpenCASCADE : trop lent sur des milliers de facettes |
| Export 3MF | **lib3mf** | trimesh seul : demande une dépendance de plus |
| Affichage 3D | **three.js** avec React Three Fiber | |

L'ensemble côté Python a été installé dans un seul environnement, sans conflit.

## Ce que le prototype a démontré

| Vérification | Résultat |
|---|---|
| Lecture du STEP | Volume identique à l'original, perçages reconnus comme cylindres |
| Justesse du calcul | Flèche d'une poutre à 2,1 % de la théorie |
| Solveur | 14 itérations internes en moyenne par étape sur un cas simple (20 au maximum), contre 558 sans multigrille |
| Pièce réelle | 17 à 45 itérations internes : la multigrille tient avec de petits perçages |
| Perçages après optimisation | Entièrement dégagés, paroi pleine à 100 % |
| Maillage final | Étanche, un seul morceau |
| STEP allégé | Solide valide, volume relu à 0,1 % près |
| Mémoire | 0,5 Go pour 1 million de voxels (cas simple) |

## Import et affichage

Mesuré le 30 décembre 2026 dans l'application, avec la feature 002.

| Mesure | Résultat |
|---|---|
| Import d'une pièce de 200 faces, jusqu'à l'affichage | 0,6 s |
| Import d'une pièce de 490 faces | 1,8 s |
| Import d'une pièce de 2 031 faces | 16 s |
| Écart entre l'affichage et la géométrie exacte | moins de 0,05 mm |
| Vue 3D avec 500 000 triangles, plan de coupe compris | 60 images/s |
| Surbrillance sous le curseur | 34 ms au pire |

Le noyau OpenCASCADE est le point délicat : il lit bien les fichiers de Fusion, mais échoue souvent sans rien dire (fichier abîmé rendu vide, face sans triangle). Le code contrôle donc chaque étape. Les pièges sont listés dans [CLAUDE.md](../CLAUDE.md), les choix dans la [recherche de la feature 002](../specs/002-import-step-visualisation/research.md).

## Projets sur disque

Mesuré le 31 décembre 2026 dans l'application, avec la feature 003, PC reposé.

| Mesure | Résultat |
|---|---|
| Accueil avec 100 projets, vignettes comprises | 0,24 s |
| Réouverture d'un projet de 490 faces, juste après le démarrage du moteur | 4,5 s |
| Écriture d'un `project.json` avec garantie contre une coupure de courant | 1,3 ms |

Un projet garde le STEP d'origine et le relit à chaque ouverture : rien de calculé n'est à tenir à jour, mais une grosse pièce demande le même temps qu'à l'import. Les choix sont dans la [recherche de la feature 003](../specs/003-projets-materiaux/research.md).

## Étude et contrôle avant calcul

Mesuré le 31 décembre 2026 dans l'application, avec la feature 004.

| Mesure | Résultat |
|---|---|
| Liste de contrôle à jour après un changement, pièce de 490 faces | 0,7 s |
| Même pièce, si seule une force change | 0,2 s |
| Même pièce, ses 484 perçages conservés d'un coup | environ 2 s |
| Matière autour d'un perçage, comparée à un calcul à la main | 0,2 % d'écart |
| Vue 3D avec 20 éléments, et pendant qu'on tire une poignée | 60 et 56 images/s |

Une zone conservée est un vrai solide, construit par le moteur à partir des triangles de la face. Le même sert au dessin, à la masse et aux contrôles ; les features 005 et 007 partiront de lui. Savoir si la pièce est assez tenue ne demande aucun calcul de structure : il suffit de regarder quels mouvements les fixations arrêtent. Les choix sont dans la [recherche de la feature 004](../specs/004-definition-etude/research.md).

## Calcul et analyse statique

Mesuré le 1er janvier 2027 dans l'application, avec la feature 005, PC bridé. « Équerre » est une pièce d'essai de 60 mm.

| Mesure | Résultat |
|---|---|
| Vérification du moteur sur cinq cas connus | 5 s |
| Flèche d'une poutre, comparée à la théorie | 1,1 % d'écart |
| Contrainte dans une poutre, puis au bord d'un trou | 0,03 %, puis 1,0 % d'écart |
| Équerre, 100 000 voxels, du clic aux couleurs | 2,4 s |
| Pièce de 490 faces, 125 000 voxels, deux cas de charge | 12 à 16 s |
| Équerre, puis grande plaque, à 1 million de voxels, deux cas | 18 s et 1,6 Go, puis 28 s et 1,7 Go |
| Changer de cas ou de couleurs | 0,1 à 0,3 s |
| Vue 3D pendant un calcul | 57 à 60 images/s |
| Préparation du calcul au tout premier lancement, puis aux suivants | 32 s, puis 1,3 s |

Le prototype comptait chaque voxel comme plein ou vide. Le moteur connaît la matière exacte de ceux que la surface traverse, et c'est ce qui rend le résultat juste dès quelques voxels d'épaisseur. À la fin de chaque calcul, il relit les forces dans les fixations et les compare aux efforts demandés : au-delà de 0,1 % d'écart, il annonce un échec au lieu d'un résultat.

Une forme lui convient mal : une boîte creuse à parois minces demande 25 à 30 s par cas à 100 000 voxels, contre 2 s pour un bloc. C'est à surveiller dans la feature 006, qui répète ce calcul à chaque étape. Les choix sont dans la [recherche de la feature 005](../specs/005-analyse-statique/research.md).

## Durées de calcul à attendre

Pour l'optimisation de la feature 006, estimées avec le prototype non optimisé : pièce de test, 2 cas de charge, 50 étapes.

| Qualité | Voxels | Taille de voxel | Durée | Origine du chiffre |
|---|---|---|---|---|
| Aperçu | 25 000 | 2,6 mm | environ 30 s | extrapolée |
| | 49 000 | 2,0 mm | environ 1 min | 30 étapes mesurées en 43 s |
| Standard | 100 000 | 1,6 mm | environ 2 min | extrapolée |
| Fin | 250 000 | 1,25 mm | 4 à 6 min | 8 étapes mesurées en 67 s |
| Très fin | 1 000 000 | 0,8 mm | 15 à 25 min | extrapolée |

La durée augmente en proportion du nombre de voxels et de cas de charge.
Le moteur de la feature 005 est différent : ces durées sont à mesurer de nouveau dans la feature 006.
Une piste d'accélération est prévue dans la feature 006 : commencer sur une grille grossière, puis affiner.

## Architecture

```text
Navigateur (React, three.js)
      │  REST + SSE (progression), uniquement sur 127.0.0.1
API FastAPI  ──────────  Projets sur disque (Documents\GenerativeFlow)
      │  deux processus séparés : l'un calcule, l'autre contrôle l'étude
Moteur Python pur (engine/)
      géométrie → voxels → calcul → optimisation → surface → export
```

- **Processus de calcul séparé** : un plantage du noyau CAO ou un calcul de 20 minutes ne bloque pas l'interface. Le contrôle de l'étude a le sien, pour rester possible pendant un calcul.
- **Pas de base de données** : un projet est un dossier, qu'on peut copier ou sauvegarder.
- **Pas de Docker** : tout s'installe nativement, et le calcul utilise directement le processeur.

## Risques et parades

| Risque | Gravité | Parade |
|---|---|---|
| La pièce imprimée est moins solide que calculé (couches, remplissage) | Forte | Feature 008 : résistance entre couches, coefficient toujours « indicatif » |
| Formes difficiles à imprimer, bras trop fins | Moyenne | Feature 009 ; en attendant, supports dans le slicer |
| Reconstruction exacte de zones conservées complexes | Moyenne | Prototype limité aux cylindres dans l'axe ; à généraliser dans la feature 007 |
| STEP allégé peu pratique dans Fusion | Moyenne | **À essayer tôt** : non testé dans Fusion à ce jour |
| Résistances de matières approximatives | Moyenne | Valeurs modifiables, à recaler sur la fiche du filament ou un essai |
| Noyau CAO qui échoue sans le dire | Moyenne | Contrôles à la lecture et au maillage, processus séparé ; essayer tôt de vraies pièces de Fusion |
| Outils frontend très récents | Faible | TypeScript figé en 5.9, versions verrouillées |

## Limites assumées

- Calcul linéaire statique : pas de choc, de fatigue, de flambage, ni de tenue à la chaleur (le PLA se ramollit vers 60 °C).
- Les contraintes locales restent approchées. Au bord d'un trou de 8 voxels, la valeur est 10 % trop faible ; à partir de 12 voxels, l'écart est de moins de 5 %. Tout près d'une fixation ou d'un effort, elle dépend surtout de la finesse, et l'application la dit peu fiable.
- Deux parois séparées par moins d'un voxel peuvent être comptées comme collées.
- Le calcul suppose de la matière pleine. Un remplissage de 15 % ne donnera pas la résistance affichée.
