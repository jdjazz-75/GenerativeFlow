# Implementation Plan: Moteur de calcul et analyse statique

**Branch**: `005-analyse-statique` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-analyse-statique/spec.md`

## Summary

Le moteur de calcul arrive dans `engine/fem`. Il remplit la pièce de voxels, calcule exactement la matière de ceux que la surface traverse, et résout l'équilibre par un gradient conjugué préconditionné par multigrille. Il donne ensuite, à la surface, le déplacement, la contrainte de von Mises et la traction ou compression la plus forte.

Sa justesse passe d'abord. Les cas de référence sont écrits avant le moteur, servent de tests, et l'utilisateur peut les rejouer depuis « À propos ». Chaque calcul relit en plus ses propres réactions avant d'être accepté.

L'étape Calcul s'ouvre ensuite. Une analyse est un travail du processus de calcul existant. Ses résultats sont un fichier du projet, que l'interface colorie sans rien redemander au serveur.

## Technical Context

**Language/Version**: Python 3.13 (backend), TypeScript 5.9 strict (frontend)

**Primary Dependencies**: NumPy, SciPy, Numba, manifold3d, FastAPI, Pydantic ; React, Zustand, TanStack Query, three.js

**Storage**: dans le projet, `analyses/<identifiant>/` (un JSON et un fichier binaire) et la qualité dans `project.json`. Dans les données de l'application, `verification.json`, `speed.json` et `numba-cache/`

**Testing**: pytest (noyaux comparés à leur équivalent NumPy ou SciPy, cas de référence dans `tests/validation`, API complète avec le vrai processus), Vitest, Playwright dans Edge

**Target Platform**: Windows 11, navigateur récent (Edge, Chrome, Firefox)

**Project Type**: application web locale (backend + frontend)

**Performance Goals**: 100 000 voxels et deux cas en moins de 30 s ; vérification complète en moins de 2 min ; changement de cas ou de champ en moins de 0,5 s ; 30 images/s pendant un calcul

**Constraints**: moins de 4 Go pour 1 million de voxels ; 2 fils laissés libres ; API en moins de 200 ms ; annulation en moins de 2 s ; N, mm et MPa seulement dans le moteur ; hors ligne

**Scale/Scope**: de 25 000 à 1 million de voxels, quelques cas de charge, une analyse par étude

### Dépendances

| Paquet | Prévu par la constitution | Besoin dans cette feature |
|---|---|---|
| numba 0.68.1 (BSD) | oui | Noyaux du calcul, en parallèle et sans matrice assemblée. Ajoute `llvmlite` 0.50.0 |
| scipy 1.18.1 (BSD) | oui | Déjà installé comme dépendance indirecte. Solveur du niveau grossier, regroupement des voxels |
| numpy 2.6.0 → 2.5.5 | oui | Numba 0.68.1, la plus récente, refuse NumPy 2.6 ([R10](research.md)) |

## Constitution Check

*Contrôlé avant la recherche, puis après la conception.*

| Principe | Conformité |
|---|---|
| I. Simplicité | Aucune mécanique nouvelle : `JobManager`, dossier de projet et vue 3D sont réutilisés. Les résultats sont des fichiers copiables. |
| II. Calcul juste et honnête | Cas de référence écrits avant le moteur. Équilibre relu après chaque cas, indépendamment du solveur. Un échec n'affiche ni n'enregistre aucune valeur. Zone peu fiable signalée. Vitesse mesurée, aucune durée inventée. |
| III. Surfaces exactes | La pièce n'est pas modifiée. Ses résultats sont dessinés sur son propre maillage, seulement redécoupé. |
| IV. Moteur indépendant | Tout est dans `engine/`, sans Pydantic ni `app/`. Calcul dans le processus existant, avec progression et annulation à chaque itération. L'API ne charge ni Numba ni SciPy. |
| V. Contrat typé | Analyse, vérification et codes d'erreur sont des schémas Pydantic. Types générés. Le fichier binaire est décrit dans un contrat. |
| VI. Ergonomie | Deux échelles de couleurs, lisibles par un daltonien et distinctes du vert et du rouge des zones. Annulation visible partout. Textes en `fr` et `en`. |
| VII. Tests utiles | `tests/validation` est créé. Chaque noyau a un équivalent simple. Un test par user story au moins, écrit avant le code. La suite rapide se lance en trois parts simultanées (`tests/fast.py`) pour rester sous 60 s. |

Résultat : conforme aux sept principes. Un écart à une contrainte de performance, la mémoire, est justifié dans [Complexity Tracking](#complexity-tracking).

## Architecture

```text
Interface                          API                               Processus de calcul
───────────                        ───                               ───────────────────
À propos ─► POST /verification ─► Verifications ──► JobManager ──► engine.fem.reference:verify
                                       │  verification.json, speed.json      │
Calcul ───► POST /analyses ─────► Analyses ───────► JobManager ──► engine.fem.analysis:analyse
                                       │  <projet>/analyses/<id>/            │
          ◄─ GET /analyses/<id>/surface ┘                                    ▼
                                            matière ─► système ─► multigrille ─► équilibre ─► surface
```

Points structurants, détaillés dans [research.md](research.md) :

- **Une seule chaîne** : les cas de référence et les vraies pièces passent par les mêmes fonctions, `engine/fem/simulation.py`. Ce qui est vérifié est ce qui sert.
- **Voxels coupés exacts** : la pièce n'est pas arrondie à la grille. Une paroi de 2 voxels est déjà juste.
- **Trois sortes de voxels, trois noyaux** : pleins (rapide, sans matrice), coupés (une matrice sur 18 déformations), porteurs de ressorts (une matrice sur 24 inconnues).
- **Lissage par voxel sous les ressorts** : cinq fois moins d'itérations, et ce sera le cœur de la feature 006.
- **Échec par défaut** : un calcul n'est réussi qu'après convergence **et** équilibre relu.
- **La comparaison avec l'étude en cours est faite par l'interface** : « périmée » n'est écrit nulle part.

## Project Structure

### Documentation (this feature)

```text
specs/005-analyse-statique/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
├── contracts/surface.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── engine/
│   ├── material.py                 matière vue par le moteur : E, ν, densité
│   ├── geometry/voxels.py          grille ; matière exacte de chaque voxel
│   ├── geometry/sampling.py        points, aires et normales répartis sur des triangles ; découpe jointive
│   ├── geometry/fine_surface.py    surface de la pièce assez fine pour porter les valeurs (user story 2)
│   ├── surface_format.py           en-tête et taille du fichier des résultats, sans NumPy : lu aussi par l'API
│   ├── fineness.py                 taille des voxels, grille et mémoire prévues, sans NumPy : lu aussi par l'API (user story 5)
│   ├── validation/walls.py         épaisseur des parois (user story 5)
│   └── fem/
│       ├── element.py              matrices du cube, de ses modes internes et d'un voxel coupé
│       ├── kernels.py              tous les noyaux Numba, courts et sans règle métier
│       ├── cells.py                listes de voxels à matrice propre : couleurs, ressorts, blocs de lissage
│       ├── multigrid.py            niveaux, cycle en V, niveau grossier
│       ├── solver.py               gradient conjugué, arrêt, échec
│       ├── stress.py               déformation au centre, contrainte à la surface
│       ├── simulation.py           la chaîne : pièce, fixations et efforts → champs et équilibre
│       ├── reference.py            cas de référence, point d'entrée `verify`
│       ├── analysis.py             point d'entrée `analyse` (user story 2)
│       ├── surface_file.py         fichier des résultats (user story 2)
│       └── warmup.py               compilation des noyaux, un par un
├── app/
│   ├── jobs/worker.py              cache de Numba ; préparation quand rien n'attend
│   ├── jobs/registry.py            VERIFY, ANALYSE ; étapes de préparation
│   ├── schemas/verification.py, analysis.py
│   ├── schemas/project.py          qualité
│   ├── services/verifications.py   résultat, version du calcul, vitesse
│   ├── services/analyses.py        lancer, installer, lister, retirer
│   ├── services/analysis_folder.py les analyses d'un projet sur le disque
│   ├── services/qualities.py       voxels visés, mémoire libre du PC (user story 5)
│   └── api/verification.py, analyses.py
└── tests/
    ├── validation/                 cas de référence et contrôles croisés
    ├── unit/                       test_voxels, test_sampling, test_element, test_kernels, test_multigrid,
    │                               test_stress, test_walls, test_fineness, test_surface_file, test_fine_surface
    └── integration/                test_verification, test_analyses, test_worker_warmup
frontend/src/
├── lib/analysis/                   fichier de surface, champs, échelle, sonde (`probe`), déformée (`deformation`), analyse périmée, qualité et parois (`useFineness`), état affiché
├── features/system/Verification.tsx   section du panneau « À propos »
├── lib/engine/interruption.ts      demander avant de perdre un calcul ; `features/jobs/InterruptNotice.tsx` l'affiche
├── features/solve/                 panneau de l'étape Calcul, légende, sonde, déformée, qualité, scène 3D
└── viewer/                         pièce colorée par valeur et déformée (`ValueSurface`, `valueGeometry`), `colorScale`, coupe hachurée (`hatch`), clic d'un outil (`onAim`)
frontend/e2e/                       verification.spec.ts, solve.spec.ts
```

**Structure Decision**: structure de `CLAUDE.md`, qui prévoyait `engine/fem`, `tests/validation` et `features/solve`.

## Ordre de réalisation

1. Dépendances, et compilation de Numba dans le processus de calcul.
2. Cas de référence, qui échouent ; puis le moteur, de l'élément à la chaîne complète, jusqu'à ce qu'ils passent.
3. Vérification dans « À propos » : première interface, seulement après l'étape 2.
4. Analyse d'une vraie pièce, puis sonde, déformée et finesse.

## Écarts aux orientations de départ

| Orientation | Choix retenu | Raison |
|---|---|---|
| Voxelisation par lancer de rayons, rayons décalés | Découpe exacte des triangles par la grille | De −22 à +8 % d'écart sur une poutre qui ne tombe pas juste, contre 1 % ([R1](research.md)) |
| Ressorts de 1 000 × E × h, faces rattachées aux voxels par distance | Ressorts de 100 × E / h par mm², en chaque point échantillonné sur la face | Jusqu'à 7 % d'écart sur une barre, contre 0,2 % ([R5](research.md)). Le principe des ressorts est gardé |
| Produit en 8 couleurs | 4 couleurs, par rangées, pour les voxels pleins ; 8 pour les autres | 2,5 fois plus rapide ([R3](research.md)) |
| Von Mises au centre des voxels, interpolée à la surface | Déformation prolongée jusqu'à la surface | L'interpolation perd 31 % dans une paroi de 4 voxels ([R6](research.md)) |
| Multigrille à 4 ou 5 niveaux | 2 à 4 niveaux, selon la taille | Un niveau trop grossier ne représente plus les parois ([R4](research.md)) |

## Complexity Tracking

| Écart | Pourquoi | Alternative plus simple, et raison de l'écarter |
|---|---|---|
| Une pièce longue, mince et en biais peut dépasser 4 Go pour 1 million de voxels : 6,0 Go mesurés sur une tige de 200 mm inclinée ([R8](research.md)) | La grille couvre toute la boîte de la pièce, vide compris, parce que les noyaux et la multigrille s'appuient sur des rangées régulières. Cette tige a 26 millions de nœuds de boîte, contre 1,4 million pour un bloc. Les autres formes mesurées tiennent dans la limite, même une boîte creuse (3,4 Go). Seule la qualité Très fin vise 1 million de voxels | Griser Très fin dès 4 Go : cela interdirait un calcul que la machine de référence, avec ses 32 Go, fait sans gêne. Ne garder que les nœuds proches de la matière supprimerait l'écart, mais demande d'indexer chaque voisin dans tous les noyaux : trop de complexité pour une forme rare |

L'utilisateur reste protégé : la mémoire est estimée avant le lancement, 6,9 Go pour cette tige. Une qualité qui dépasse la mémoire libre est grisée avec sa raison, et refusée si elle est quand même demandée (FR-032).
