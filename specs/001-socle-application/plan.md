# Implementation Plan: Socle de l'application

**Branch**: `001-socle-application` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-socle-application/spec.md`

## Summary

Un double-clic sur `start.bat` lance un serveur local unique qui sert à la fois l'interface et l'API, puis ouvre le navigateur. L'interface reprend la disposition et la navigation 3D de Fusion. Un processus de calcul séparé exécute les traitements longs, et un flux d'événements unique transmet au navigateur l'état du moteur et la progression.

Le code est écrit de zéro : le dépôt ne contient que des prototypes, sans rapport avec cette feature.

## Technical Context

**Language/Version**: Python 3.13 (backend), TypeScript 5.9 strict (frontend), Windows PowerShell 5.1 (lancement)

**Primary Dependencies**: FastAPI, Uvicorn, Pydantic 2, psutil ; React 19, Vite 8, Tailwind 4, three.js, @react-three/fiber, @react-three/drei, TanStack Query, Zustand, i18next, react-i18next, lucide-react, openapi-fetch

**Storage**: fichiers dans `%LOCALAPPDATA%\GenerativeFlow` (préférences en JSON, journaux, verrou d'instance)

**Testing**: pytest, httpx, ruff, mypy ; Vitest, Testing Library, ESLint, Playwright avec Edge déjà installé

**Target Platform**: Windows 11, navigateur récent (Edge, Chrome, Firefox)

**Project Type**: application web locale (backend + frontend)

**Performance Goals**: interface utilisable en moins de 10 s ; API en moins de 200 ms pendant un traitement ; vue 3D à 30 images/s au moins

**Constraints**: hors ligne, `127.0.0.1` uniquement, annulation en moins de 2 s, perte du moteur visible en moins de 5 s

**Scale/Scope**: un utilisateur, un traitement à la fois, un écran principal

### Dépendances ajoutées hors du tableau de la constitution

| Paquet | Besoin dans cette feature |
|---|---|
| psutil | Mémoire et cœurs (FR-024), ports déjà en écoute (FR-004), contrôle des processus restants dans les tests (SC-005) |
| openapi-fetch, openapi-typescript | Client typé généré depuis OpenAPI (principe V) |
| lucide-react | Icônes prévues par la charte graphique |
| jsdom **29**, Testing Library | Tests des composants. jsdom 30 et 31 refusent Node 22.17 |

`three-mesh-bvh`, `build123d`, `numba` et le reste du moteur ne sont pas installés ici : aucune exigence de la feature n'en a besoin.

## Constitution Check

*Contrôlé avant la recherche, puis après la conception.*

| Principe | Conformité |
|---|---|
| I. Simplicité | Un serveur, un port, pas de base de données ni de file de messages. Polices et textures générées localement, aucun appel réseau. |
| II. Calcul juste et honnête | Aucun calcul mécanique ici. Le principe s'applique à la démonstration : un traitement perdu ou interrompu n'est jamais affiché comme réussi. |
| III. Surfaces exactes | Sans objet : aucune géométrie. |
| IV. Moteur indépendant | `engine/` ne contient que le modèle de progression et la démonstration. Un test vérifie qu'il n'importe ni `app/`, ni FastAPI, ni Pydantic. Processus de calcul séparé, relancé seul après un plantage. |
| V. Contrat typé | Schémas Pydantic, types générés, contrôle de fraîcheur. Codes d'erreur énumérés dans OpenAPI, donc une traduction manquante ne compile pas. |
| VI. Ergonomie | Gestes de Fusion, clés `fr` et `en` comparées par un test, règle ESLint contre les textes en dur. |
| VII. Tests utiles | Au moins un test automatisé par user story ; suite rapide sous 60 s ; lancement réel et plantage marqués `slow`. |

Résultat : conforme, sans dérogation.

## Architecture

```text
start.bat → start.ps1 → python -m app
                          │
                          ├─ launcher : installation complète ? instance unique ? port libre ?
                          │
                          └─ Uvicorn, 127.0.0.1:8421 (jusqu'à 8430)
                               ├─ /        frontend/dist
                               ├─ /api     routes HTTP
                               └─ /api/events   flux SSE : moteur + traitement en cours
                                      ▲
                                 JobManager (un fil de surveillance)
                                      │  Pipe + Event d'annulation
                                      ▼
                               processus de calcul (spawn) → engine/
```

Points structurants, détaillés dans [research.md](research.md) :

- **Instance unique** par un verrou de fichier tenu par Windows, libéré même après un plantage.
- **Un seul flux SSE** qui envoie toujours l'état complet, à chaque changement et au moins une fois par seconde. Recharger la page, ouvrir un second onglet ou se reconnecter suivent le même chemin.
- **Annulation** : demande coopérative, puis arrêt forcé après **1,5 s** pour tenir les 2 s de SC-003.
- **À propos** s'ouvre dans le panneau de droite et ne recouvre jamais la vue 3D.

## Project Structure

### Documentation (this feature)

```text
specs/001-socle-application/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md           # HTTP et SSE
│   └── launcher.md      # start.bat, install.bat, python -m app
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
install.bat, install.ps1     installation et mise à jour, relançables sans risque
start.bat, start.ps1         lancement
backend/
├── pyproject.toml           dépendances directes, ruff, mypy, pytest
├── requirements.lock        toutes les versions figées
├── app/
│   ├── __main__.py          python -m app
│   ├── main.py              create_app() et app
│   ├── core/                config.py, errors.py, files.py, logs.py, security.py
│   ├── launcher/            cli.py, install_check.py, instance.py, ports.py, messages.py
│   ├── api/                 health.py, system.py, preferences.py, jobs.py, events.py, frontend.py
│   ├── schemas/             common.py, system.py, preferences.py, jobs.py
│   ├── services/            system_info.py, preferences.py
│   ├── jobs/                manager.py, worker.py, registry.py
│   └── tools/               export_openapi.py
├── engine/                  progress.py, demo.py
└── tests/                   unit/, integration/
frontend/
├── package.json, package-lock.json, index.html
├── vite.config.ts, tsconfig.json, eslint.config.js, playwright.config.ts
├── public/                  icônes et image d'accueil (originaux dans docs/images/)
├── e2e/                     shell.spec.ts, navigation.spec.ts, engine.spec.ts, preferences.spec.ts
└── src/
    ├── main.tsx, index.css
    ├── app/                 App, AppBar, StepTabs, Ribbon, BrowserPanel, PropertiesPanel, StatusBar, EngineBanner, Splash
    ├── features/            system/ (À propos), jobs/ (progression), preferences/
    ├── viewer/              Viewer, GroundGrid, ViewCube, CubeMaterial, cubeShape, AxisTriad, NavigationBar, navigation
    ├── components/          Button, Tooltip, Menu, SidePanel
    ├── lib/                 api/ (généré + client), engine/ (connexion SSE), preferences/ (état partagé), format/
    └── i18n/                fr.json, en.json
```

**Structure Decision**: structure imposée par `CLAUDE.md`. Deux ajouts : `backend/app/launcher/`, pour que la logique de démarrage soit testée en Python au lieu de vivre dans un script PowerShell, et `backend/app/tools/` pour l'export OpenAPI.

## Écarts aux orientations de départ

| Orientation | Choix retenu | Raison |
|---|---|---|
| Arrêt forcé après 2 s | 1,5 s | SC-003 demande un arrêt **en moins de** 2 s, arrêt forcé compris |
| Compiler le noyau Numba au premier lancement | Reporté à la feature 005 | Aucun noyau n'existe encore. Le nombre de fils est déjà limité par variable d'environnement avant tout import du moteur. |

## Complexity Tracking

Aucune dérogation à justifier.
