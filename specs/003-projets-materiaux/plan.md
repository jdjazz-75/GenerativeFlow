# Implementation Plan: Projets et matériaux

**Branch**: `003-projets-materiaux` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-projets-materiaux/spec.md`

## Summary

Un projet est un dossier avec un fichier `project.json`, le STEP d'origine et une vignette. Le serveur décide du projet ouvert, comme il décide déjà de la pièce en cours. Un import réussi crée le projet juste avant d'installer la pièce. Ouvrir un projet relance la lecture de son STEP par le traitement de la feature 002, avec le solide et l'unité enregistrés : il n'y a qu'un seul chemin vers une pièce affichée.

L'interface gagne un accueil, affiché quand aucun projet n'est ouvert. Elle garde le contenu modifiable (note, étude) dans un store, l'envoie au serveur au plus 1 s après un changement, et y tient l'historique d'annulation. La bibliothèque de matières est un fichier de l'installation, et chaque projet garde sa copie des valeurs.

## Technical Context

**Language/Version**: Python 3.13 (backend), TypeScript 5.9 strict (frontend)

**Primary Dependencies**: FastAPI, Pydantic ; React, Zustand, TanStack Query, three.js. Une seule dépendance ajoutée : `send2trash`

**Storage**: un dossier par projet, dans `Documents\GenerativeFlow` par défaut. Bibliothèque et emplacement des projets dans le dossier de données de l'installation (`%LOCALAPPDATA%\GenerativeFlow`)

**Testing**: pytest (dossiers temporaires, vrai processus de calcul), Vitest, Playwright dans Edge

**Target Platform**: Windows 11, navigateur récent (Edge, Chrome, Firefox)

**Project Type**: application web locale (backend + frontend)

**Performance Goals**: accueil en moins de 2 s avec 100 projets ; projet de moins de 500 faces ouvert en moins de 5 s

**Constraints**: 5 s de travail perdues au plus ; jamais de projet illisible après un arrêt brutal ; rien n'est supprimé sans corbeille ; hors ligne

**Scale/Scope**: une centaine de projets, un seul ouvert à la fois ; une dizaine de matières

### Dépendances ajoutées

| Paquet | Prévu par la constitution | Besoin dans cette feature |
|---|---|---|
| send2trash 2.2.0 (BSD) | non | Corbeille de Windows (FR-023). Python ne sait pas y envoyer un fichier ; l'appel direct à Windows demande une structure et une table d'erreurs que ce paquet contient déjà. Aucun paquet indirect. |
| types-send2trash (développement) | non | `mypy --strict` |

## Constitution Check

*Contrôlé avant la recherche, puis après la conception.*

| Principe | Conformité |
|---|---|
| I. Simplicité | Pas de base de données : des dossiers lisibles et copiables. Une dépendance, justifiée ci-dessus. Pas de cache de la pièce dans le projet : elle est relue. |
| II. Calcul juste et honnête | Le projet garde les valeurs de matière utilisées. Un écart avec la bibliothèque est montré. Les valeurs fournies sont dites indicatives. `engine/fem` et `engine/topopt` ne sont pas touchés. |
| III. Surfaces exactes | Le STEP d'origine est copié octet pour octet, et toujours relu par le même code. |
| IV. Moteur indépendant | Un seul ajout dans `engine/` : `importing.py` refuse un numéro de solide absent du fichier (`model.step` remplacé à la main). L'ouverture passe par le processus de calcul, avec progression et annulation. |
| V. Contrat typé | `project.json`, bibliothèque et échanges sont des schémas Pydantic. Types générés. Erreurs par code. |
| VI. Ergonomie | Menu « Projet », flèches et raccourcis habituels. Suppression confirmée et récupérable. Textes en `fr` et `en`. |
| VII. Tests utiles | Un test par user story au moins, écrits avant le code. Aucun test n'écrit dans les Documents ni dans la corbeille de l'utilisateur. |

Résultat : conforme, sans dérogation.

## Architecture

```text
Interface                           API                                    Disque
───────────                         ───                                    ──────
accueil ── GET /projects ────────►  ProjectFolder.list() ───────────────►  Documents\GenerativeFlow\*\project.json
import  ── POST /model/import ───►  ModelStore ─► import_step ─ succès ─►  Workspace crée le projet, puis la pièce s'affiche
ouvrir  ── POST /projects/open ──►  model.step copié dans la séance ─► import_step ─ succès ─► Workspace ouvre le projet
note, étude (1 s au plus) ───────►  PUT /project/content ───────────────►  project.json (temporaire, puis remplacement)
SSE : project_revision a changé ◄── Workspace
```

Points structurants, détaillés dans [research.md](research.md) :

- **Trois services** : `project_folder` lit et écrit les dossiers, sans état ; `workspace` tient le projet ouvert ; `model_store` garde la pièce, comme avant.
- **Un seul chemin vers la pièce** : import, choix d'un solide, correction d'unité et ouverture finissent tous dans `ModelStore._install`. Chacun dit ce que le projet devient, juste avant que la pièce soit visible.
- **Le nom du projet est celui du dossier**. Il n'est écrit nulle part ailleurs : renommer dans l'explorateur suffit.
- **Un projet apparaît d'un coup** : il est préparé dans un dossier de travail, puis renommé. Un arrêt brutal ne laisse jamais un projet à moitié créé.
- **Révision du contenu** : un onglet en retard est refusé (`project_changed`) et relit l'état du serveur.

## Project Structure

### Documentation (this feature)

```text
specs/003-projets-materiaux/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md             # HTTP et SSE
│   └── project-folder.md  # dossier d'un projet et project.json
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── core/files.py               write_atomically (écriture forcée sur le disque), attente d'un fichier retenu
│   ├── core/windows.py             dossier Documents réel, corbeille disponible, explorateur
│   ├── schemas/project.py          ProjectFile, Study, ProjectSummary, ProjectList, OpenProject…
│   ├── schemas/material.py         Material, MaterialLibrary
│   ├── services/project_names.py   règles des noms, nom proche et libre
│   ├── services/project_folder.py  liste, lecture, écriture, création, renommage, copie, suppression
│   ├── services/project_versions.py  mise à jour d'un ancien project.json
│   ├── services/workspace.py       projet ouvert, révisions, ouverture et fermeture
│   ├── services/materials.py       bibliothèque
│   └── api/projects.py, api/project.py, api/materials.py
└── tests/
    ├── fixtures/project_v1.json    vrai fichier de la version 1, à garder pour toujours
    ├── unit/                       test_project_names, test_project_folder, test_project_versions, test_files, test_materials
    └── integration/                test_projects, test_workspace, test_materials_api
frontend/src/
├── app/                     App (accueil ou espace de travail), Workspace, AppBar, StatusBar
├── lib/project/             projectStore (contenu, historique), sync (enregistrement), useProjects, actions
├── lib/material/            useMaterials, limits (bornes), comparison (écart avec la bibliothèque)
├── features/projects/       Home, ProjectCard, ProjectMenu, RenameDialog, DeleteDialog, NoteField, SaveStatus,
│                            LocationPanel, UndoButtons
├── features/materials/      MaterialsPanel, MaterialForm, StudyMaterial
├── viewer/thumbnail.ts      image de la pièce seule
└── components/              Dialog, NumberField
frontend/e2e/                projects.spec.ts, materials.spec.ts, undo.spec.ts ; fixtures.ts et parts.ts adaptés à l'accueil
```

**Structure Decision**: structure de `CLAUDE.md`. L'étude et son historique vont dans `lib/project`, car la feature 004 y ajoutera les fixations et les efforts. L'accueil et la bibliothèque sont deux domaines séparés.

## Écarts aux orientations de départ

| Orientation | Choix retenu | Raison |
|---|---|---|
| Dossier `results/` dans chaque projet | Réservé, mais pas créé | Rien n'y est écrit avant la feature 005 |
| Une fonction de migration par version | Mécanisme en place, liste vide | La version 1 est la première. Le mécanisme est vérifié avec une fausse version ancienne, et `project_v1.json` est gardé pour la prochaine |
| « Garder une copie de la version précédente » | Deux copies : le dernier enregistrement (`project.previous.json`) et l'ancien format (`project.v1.json`) | La première répare un fichier abîmé à la main, la seconde répond à FR-015 |
| Enregistrement différé de 1 s | 1 s après le **premier** changement, sans repartir à zéro | Une saisie continue repousserait sinon l'enregistrement sans fin (SC-001) |
| `send2trash` seul | Précédé d'un contrôle du disque | Sans corbeille, il efface pour de bon, sans erreur |

## Complexity Tracking

Aucune dérogation à justifier.
