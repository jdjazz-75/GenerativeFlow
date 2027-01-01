# Implementation Plan: Définition de l'étude

**Branch**: `004-definition-etude` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-definition-etude/spec.md`

## Summary

L'étape Étude s'ouvre. L'étude, réduite jusqu'ici à une matière, gagne une masse visée, des fixations, des cas de charge et des zones. Elle reste dans `project.json`, qui passe à la version 2, et profite de l'enregistrement et de l'annulation de la feature 003.

L'utilisateur la modifie avec des outils qui s'ouvrent à droite, dont les faces sont la sélection de la vue 3D. À chaque changement, l'interface envoie l'étude au serveur, qui répond par une liste de codes : ce qui manque, ce qui bloque, ce qui surprend. Les règles sont dans `engine/validation`. Elles s'appuient sur un vrai solide des zones conservées, calculé à partir du maillage de la pièce, qui sert aussi à les dessiner. Ce calcul tourne dans un petit processus à part, pour que l'application réponde toujours.

## Technical Context

**Language/Version**: Python 3.13 (backend), TypeScript 5.9 strict (frontend)

**Primary Dependencies**: FastAPI, Pydantic, NumPy ; React, Zustand, TanStack Query, three.js, drei (`TransformControls`, `Html`). Une seule dépendance ajoutée : `manifold3d`

**Storage**: `project.json`, version 2. L'unité de force est dans les préférences de l'application

**Testing**: pytest (règles par appel direct, API complète avec le vrai processus), Vitest, Playwright dans Edge

**Target Platform**: Windows 11, navigateur récent (Edge, Chrome, Firefox)

**Project Type**: application web locale (backend + frontend)

**Performance Goals**: liste de contrôle à jour en moins de 1 s jusqu'à 500 faces ; masse estimée en moins de 100 ms ; 30 images/s avec 20 éléments

**Constraints**: API en moins de 200 ms pendant un contrôle ; aucune zone conservée hors de la pièce ; N, mm et MPa seulement dans le moteur ; hors ligne

**Scale/Scope**: quelques études par projet, une vingtaine d'éléments par étude, pièces jusqu'à 500 000 triangles

### Dépendance ajoutée

| Paquet | Prévu par la constitution | Besoin dans cette feature |
|---|---|---|
| manifold3d 4.0.0 (Apache 2.0) | oui | Masse exacte des zones conservées, recouvrements, dessin limité à la pièce (FR-028, FR-038, SC-007). Aucun paquet indirect nouveau. |

## Constitution Check

*Contrôlé avant la recherche, puis après la conception.*

| Principe | Conformité |
|---|---|
| I. Simplicité | Une dépendance, prévue. Pas de nouvelle mécanique : `JobManager`, sélection, historique et enregistrement sont réutilisés. Un second processus, justifié par une mesure ([R2](research.md)). |
| II. Calcul juste et honnête | Forces en N dès l'API, conversion avant. Le contrôle dit quel mouvement est libre et donne les deux masses. `engine/fem` et `engine/topopt` n'existent pas encore. |
| III. Surfaces exactes | Les zones conservées partent du maillage à 0,05 mm près, et s'arrêtent à la pièce. |
| IV. Moteur indépendant | Règles et géométrie dans `engine/`, sans Pydantic ni `app/`. Calcul dans un processus séparé, avec progression ; une demande remplacée par une plus récente est abandonnée. Un plantage relance ce processus sans perdre l'étude. |
| V. Contrat typé | Étude, contrôles et codes sont des schémas Pydantic. Types générés. |
| VI. Ergonomie | Couleurs de zones réservées, doublées d'un symbole. Entrée et Échap. Tout s'annule. Textes en `fr` et `en`. |
| VII. Tests utiles | Un test par user story au moins, écrits avant le code. Un jeu d'études fausses, une par règle. Volumes comparés à des calculs à la main. |

Résultat : conforme, sans dérogation.

## Architecture

```text
Interface                                  API                               Processus de contrôle
───────────                                ───                               ────────────────────
outil ─ OK ─► projectStore (historique) ─► PUT /project/content ─► project.json
                  │
                  ├─ 150 ms ─► POST /study/check ──► StudyChecks ─► engine.validation : codes et volumes
                  │                                     (attend)
étude + saisie ───┴─ zones ──► POST /study/preserved ─► StudyChecks ─► maillage vert (GFM1)
```

Points structurants, détaillés dans [research.md](research.md) :

- **Une seule définition d'une zone conservée** : un solide construit par `engine/geometry/layers.py`. Masse, recouvrement et dessin en découlent, et les features 005 et 007 le reprendront.
- **L'interface n'a pas de règle de contrôle** : elle associe un code à un texte, une ligne et un outil.
- **Les faces d'un outil sont la sélection** : pas de second mode de désignation.
- **Une validation = une modification** : l'étude ne change qu'au clic sur « OK ».
- **`engine/study.py`** décrit l'étude pour le moteur, avec des dataclasses sans dépendance. C'est le seul module de `engine/` que l'API charge ; elle ne charge toujours ni NumPy ni le noyau CAO.

## Project Structure

### Documentation (this feature)

```text
specs/004-definition-etude/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── engine/
│   ├── study.py                    étude vue par le moteur : dataclasses, N et mm
│   ├── units.py                    unités des fichiers STEP, en mm
│   ├── geometry/mesh_file.py       maillage affiché : format GFM1, écriture (repris de tessellation.py) et lecture
│   ├── geometry/part.py            pièce relue de son dossier : maillage, faces, perçages, solide
│   ├── geometry/layers.py          matière sous une face, zones interdites
│   └── validation/
│       ├── movement.py             mouvements encore libres
│       ├── directions.py           vecteur d'un effort
│       ├── checks.py               les règles, une fonction chacune
│       └── checking.py             points d'entrée du processus : check_study, preserved_mesh
├── app/
│   ├── schemas/study.py            Study et ses éléments, StudyReport, CheckCode
│   ├── schemas/project.py          studies, active_study_id ; version 2
│   ├── services/project_versions.py  mise à jour de la version 1
│   ├── services/studies.py         première étude, zones interdites à l'échelle d'une unité corrigée
│   ├── services/study_checks.py    étude convertie pour le moteur, appel du processus `checks`
│   ├── services/workspace.py       ouverture, création, unité corrigée
│   └── api/study.py
└── tests/
    ├── fixtures/project_v2.json    vrai fichier de la version 2, à garder pour toujours
    ├── fixtures/directions.json    directions attendues, lues aussi par les tests de l'interface
    ├── support/studies.py          études justes et fausses, une par règle
    ├── support/engine_parts.py     pièces lues une fois pour tous les tests du moteur
    ├── unit/                       test_layers, test_movement, test_directions, test_checks, test_project_versions
    └── integration/                test_study_checks, test_workspace
frontend/src/
├── app/                     étape active, ruban et panneaux selon l'étape
├── lib/study/               model (étude active, noms, numéros), edit (changements d'une étude),
│                            studies (créer, dupliquer, supprimer, afficher une étude), force, direction,
│                            input (saisie d'un outil), numberInput, studyStore (outil, affichage), names, mass,
│                            useStudyReport, checks (code → texte et outil), useWantedField,
│                            preserved (ce qui est conservé, choisi ou d'office), usePreservedMesh, useStillness,
│                            obstacles (place, départ et poignées des zones interdites)
├── lib/format/naming.ts     nom déjà pris, premier nom libre : matières, cas de charge et études
├── features/study/          StudyList, StudyTree, StudyTools (ruban), ToolPanel, SupportTool, LoadTool,
│                            LoadCaseTool, PreservedTool, ObstacleTool, StudyNameTool, NameField, FacesField,
│                            ThicknessField, VectorField, TargetMass, CheckList, scene/
├── components/              Tree, ChoiceField
└── viewer/                  Viewer accepte un contenu et des teintes de faces ; useSelectionActions ; probe
frontend/e2e/                study.spec.ts, study-cases.spec.ts, study-zones.spec.ts, study-obstacles.spec.ts ; studies.ts (aides communes)
```

**Structure Decision**: structure de `CLAUDE.md`. Un domaine `study` côté interface, déjà prévu. Côté moteur, `validation/` ne contient que des règles ; la géométrie qu'elles utilisent est dans `geometry/`, pour les features suivantes.

## Ordre de réalisation

La liste de contrôle passe avant les outils 3D : ses règles sont écrites et essayées sur des études volontairement fausses, sans interface. Le format de `project.json` ne change qu'une fois, dans les fondations.

## Écarts aux orientations de départ

| Orientation | Choix retenu | Raison |
|---|---|---|
| Zones conservées dessinées côté client, à partir des axes et rayons | Dessinées à partir du solide calculé par le moteur | Une épaisseur plus grande que la pièce dépasserait de l'autre côté (FR-028), et la masse demanderait une seconde définition ([R1](research.md)). Flèches et zones interdites restent dessinées côté client |
| « Dans le plan perpendiculaire à l'axe ou le long de l'axe » pour un perçage | Les deux, et tout vecteur | Réponse donnée en clarification. Un effort en biais n'est pas plus difficile à répartir |

## Complexity Tracking

Aucune dérogation à justifier.
