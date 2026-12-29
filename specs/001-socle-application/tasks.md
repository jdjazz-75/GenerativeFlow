# Tasks: Socle de l'application

**Input**: documents de `/specs/001-socle-application/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: demandés pour chaque user story, écrits avant le code qu'ils vérifient.

**Format** : `[ID] [P?] [Story] Description`. `[P]` = réalisable en parallèle (fichiers différents, aucune dépendance en attente).

## Phase 1: Setup

**Purpose**: outils installés et versions figées.

- [X] T001 Créer `backend/pyproject.toml` (dépendances directes figées, ruff, mypy strict sur `app` et `engine`, pytest avec marqueur `slow` et mesure de couverture), créer `backend/.venv` et figer `backend/requirements.lock`
- [X] T002 [P] Créer `frontend/package.json`, `tsconfig.json`, `vite.config.ts` (relais `/api`, Vitest), `eslint.config.js` (textes en dur interdits), `index.html`, puis installer et figer `package-lock.json`
- [X] T003 [P] Compléter `.gitignore` pour les fichiers produits par cette feature (empreinte d'installation, sorties Playwright)

---

## Phase 2: Foundational

**Purpose**: aller-retour complet interface → API → processus de calcul. Bloque toutes les user stories.

### Tests

- [X] T004 [P] Test de frontière dans `backend/tests/unit/test_engine_boundary.py` : `engine/` n'importe ni `app`, ni `fastapi`, ni `pydantic`
- [X] T005 [P] Test de sécurité dans `backend/tests/integration/test_security.py` : `Host` étranger refusé, `Origin` étranger refusé sur PUT et POST, erreur au format `{ code, params }`, `/api/inconnu` en 404 `not_found`
- [X] T006 [P] Test du gestionnaire dans `backend/tests/integration/test_jobs_roundtrip.py` : un traitement court passe par `queued`, `running`, `succeeded` ; progression croissante ; nombre de fils limité dans le processus de calcul
- [X] T007 [P] Test de contrat dans `backend/tests/unit/test_openapi.py` : `frontend/src/lib/api/openapi.json` est identique au schéma de l'application, et les versions de `pyproject.toml` sont celles de `requirements.lock`
- [X] T008 [P] Test des langues dans `frontend/src/i18n/i18n.test.ts` : mêmes clés, aucune valeur vide, mêmes paramètres insérés dans `fr.json` et `en.json`

### Implémentation

- [X] T009 [P] Créer `backend/engine/__init__.py`, `backend/engine/progress.py` (progression, demande d'annulation, exceptions `Cancelled` et `EngineError`) et `backend/engine/demo.py` (compte à rebours)
- [X] T010 [P] Créer `backend/app/core/config.py` (dossier de données, variables d'environnement, nombre de fils) et `backend/app/core/logs.py` (`app.log` et `worker.log`, taille limitée, rien dans la console)
- [X] T011 Créer `backend/app/schemas/common.py` (`ErrorInfo.code` et `ErrorInfo.params` selon `data-model.md`), `backend/app/schemas/jobs.py` (`Job.id`, `Job.kind`, `Job.status`, `Job.progress`, `Job.result`, `Job.error`, `EngineEvent.instance_id` et `EngineEvent.job` selon `data-model.md`), `backend/app/core/errors.py` (`AppError` et gestionnaires) et `backend/app/core/security.py`
- [X] T012 Créer `backend/app/jobs/registry.py`, `backend/app/jobs/worker.py` (boucle, limite de fils, surveillance du parent) et `backend/app/jobs/manager.py` (démarrage, états, progression, abonnements) selon R6 de `research.md`
- [X] T013 Créer `backend/app/api/health.py`, `backend/app/api/jobs.py`, `backend/app/api/events.py` et `backend/app/main.py` (`create_app`) selon `contracts/api.md`
- [X] T014 Créer `backend/app/api/frontend.py` : service de `frontend/dist`, cache et types MIME selon R9 de `research.md`, avec son test `backend/tests/integration/test_frontend_files.py`
- [X] T015 Créer `backend/app/tools/export_openapi.py`, les scripts `gen:api` et `check:api` de `frontend/package.json`, et générer `frontend/src/lib/api/openapi.json` et `schema.d.ts`
- [X] T016 Créer `frontend/src/lib/api/client.ts` et `errors.ts`, `frontend/src/lib/engine/` (connexion SSE et état du moteur), `frontend/src/i18n/`, `frontend/src/index.css` (jetons de thème clair et sombre)
- [X] T017 Créer `frontend/src/main.tsx` et une première `frontend/src/app/App.tsx`, puis vérifier l'aller-retour réel : lancer la démonstration depuis le navigateur et voir sa progression

**Checkpoint**: la démonstration va du navigateur au processus de calcul et revient.

---

## Phase 3: User Story 1 - Démarrer d'un double-clic (Priority: P1) 🎯 MVP

**Goal**: installer avec une commande, lancer d'un double-clic, arrêter en fermant la fenêtre.

**Independent Test**: contrôles 1, 2, 3 et 10 de `quickstart.md`.

### Tests

- [X] T018 [P] [US1] Tests unitaires dans `backend/tests/unit/test_launcher.py` : installation incomplète ou périmée, choix du port (libre, occupé sur `127.0.0.1`, occupé sur `0.0.0.0`, aucun libre), messages dans les deux langues
- [X] T019 [P] [US1] Tests réels `slow` dans `backend/tests/integration/test_launch.py` : démarrage sous 10 s, second lancement sans deuxième serveur, deux lancements simultanés, port de repli, écoute limitée à `127.0.0.1`, serveur tué sans processus restant, relance après arrêt brutal

### Implémentation

- [X] T020 [P] [US1] Créer `backend/app/launcher/install_check.py` et `backend/app/launcher/messages.py` selon R11 et R12 de `research.md`
- [X] T021 [P] [US1] Créer `backend/app/launcher/instance.py` (verrou, `runtime.json`) et `backend/app/launcher/ports.py` selon R1 et R2 de `research.md`
- [X] T022 [US1] Créer `backend/app/launcher/cli.py` et `backend/app/__main__.py` : codes de sortie, attente du serveur, ouverture du navigateur, selon `contracts/launcher.md`
- [X] T023 [US1] Créer `install.bat`, `install.ps1`, `start.bat` et `start.ps1` à la racine
- [X] T024 [US1] Vérifier en réel la fermeture de la fenêtre de commande, au repos et pendant une démonstration, et dans un dossier avec espaces et accents (FR-005, SC-005)
- [X] T063 [US1] Demande de l'utilisateur : écran d'accueil de 5 s au lancement (FR-031), dans `frontend/src/app/Splash.tsx`, `frontend/src/main.tsx` et `backend/app/launcher/cli.py`, avec tests Vitest, Playwright et de lancement réel

**Checkpoint**: l'application se lance et s'arrête comme un logiciel ordinaire.

---

## Phase 4: User Story 2 - Se repérer dans l'interface et naviguer en 3D (Priority: P1)

**Goal**: disposition et gestes de Fusion.

**Independent Test**: contrôle 4 de `quickstart.md`.

### Tests

- [X] T025 [P] [US2] Tests Vitest dans `frontend/src/viewer/navigation.test.ts` (double-clic du milieu, pas de grille, boutons de souris selon le mode, orientations du cube) et `frontend/src/app/steps.test.ts` (étapes accessibles)
- [X] T026 [P] [US2] Parcours Playwright dans `frontend/e2e/shell.spec.ts` (chaque zone présente, étapes grisées avec infobulle, 1280 px sans défilement, moins de 1280 px avec défilement et sans superposition, message si la 3D est indisponible) et `frontend/e2e/navigation.spec.ts` (molette, milieu, Maj + milieu, double-clic, F6, cube, aucune requête externe)

### Implémentation

- [X] T027 [P] [US2] Créer `frontend/src/components/Button.tsx`, `Tooltip.tsx` et `SidePanel.tsx`
- [X] T028 [P] [US2] Créer `frontend/src/viewer/navigation.ts`, `cameraController.ts`, `textTexture.ts` et `viewerStore.ts`
- [X] T029 [US2] Créer `frontend/src/viewer/Viewer.tsx`, `GroundGrid.tsx`, `AxisTriad.tsx` et `ViewCube.tsx` selon R10 de `research.md`, avec un message si la 3D n'est pas disponible
- [X] T030 [US2] Créer `frontend/src/viewer/NavigationBar.tsx` : tourner, déplacer, zoomer, cadrer au bouton gauche (FR-014)
- [X] T031 [US2] Créer `frontend/src/app/AppBar.tsx`, `StepTabs.tsx`, `steps.ts`, `Ribbon.tsx`, `BrowserPanel.tsx`, `PropertiesPanel.tsx`, `StatusBar.tsx` et terminer `App.tsx`. Le bouton de démonstration se place provisoirement dans le panneau de propriétés, jusqu'à T038
- [X] T032 [US2] Contrôler le rendu sur captures d'écran, en thème clair, à 1280 et 1920 px
- [X] T056 [US2] Retour du premier essai : glisser le cube de vue tourne la vue (FR-012), dans `frontend/src/viewer/ViewCube.tsx`, `cameraController.ts` et `navigation.ts`, avec tests Vitest et Playwright
- [X] T057 [US2] Retour du deuxième essai : cube de vue en forme de dé, arêtes finement arrondies, coins biseautés et sélection en dégradé, dans `frontend/src/viewer/cubeShape.ts`, `CubeMaterial.tsx` et `ViewCube.tsx`, avec tests Vitest
- [X] T064 [US2] Demande de l'utilisateur : nouvelle icône dans l'onglet et la barre d'application, image dans « À propos » et dans `README.md`, originaux dans `docs/images/`

**Checkpoint**: les deux stories P1 fonctionnent. Arrêt pour essai par l'utilisateur.

---

## Phase 5: User Story 3 - Suivre et annuler un traitement long (Priority: P2)

**Goal**: progression, annulation et erreurs, réutilisables par tous les calculs.

**Independent Test**: contrôles 5 et 6 de `quickstart.md`.

### Tests

- [X] T033 [P] [US3] Tests dans `backend/tests/integration/test_jobs_lifecycle.py` : annulation coopérative, annulation forcée d'un traitement sourd sous 2 s, second traitement refusé, processus tué puis nouveau traitement réussi, annulation au moment de la fin, API sous 200 ms pendant un traitement qui occupe tous les fils autorisés (constitution, principe IV)
- [X] T034 [P] [US3] Tests dans `frontend/src/features/jobs/JobProgress.test.tsx` : chaque état affiché, actions grisées si le moteur est perdu, traitement perdu après redémarrage
- [X] T035 [P] [US3] Parcours Playwright dans `frontend/e2e/engine.spec.ts` : démonstration complète, annulation, rechargement en cours de route, second onglet, processus tué avec erreur affichée en moins de 3 s (SC-004), fluidité de la vue 3D (SC-007)

### Implémentation

- [X] T036 [US3] Compléter `backend/app/jobs/manager.py` : annulation, arrêt forcé après 1,5 s, plantage et remplacement du processus, selon les transitions de `Job.status` dans `data-model.md`
- [X] T037 [US3] Ajouter l'annulation à `backend/app/api/jobs.py` et régénérer les types du frontend
- [X] T038 [US3] Créer `frontend/src/features/jobs/JobProgress.tsx` dans la barre d'état et `TestEngineButton.tsx` dans la page « À propos », à la place du bouton provisoire

---

## Phase 6: User Story 4 - Savoir si le moteur fonctionne (Priority: P2)

**Goal**: état du moteur toujours visible, diagnostic accessible.

**Independent Test**: contrôles 7 et 8 de `quickstart.md`.

### Tests

- [X] T039 [P] [US4] Tests dans `backend/tests/integration/test_system.py` : informations système, ouverture du dossier du journal (appel simulé), journal limité en taille
- [X] T040 [P] [US4] Tests dans `frontend/src/lib/engine/connection.test.ts` : perte par coupure, perte par silence de 4 s, reconnexion, changement d'instance
- [X] T041 [P] [US4] Parcours Playwright dans `frontend/e2e/engine.spec.ts` : serveur tué puis relancé, bandeau, vue 3D utilisable, retour sans recharger la page

### Implémentation

- [X] T042 [US4] Créer `backend/app/schemas/system.py` (`SystemInfo.cpu_threads_used` selon `data-model.md`), `backend/app/services/system_info.py` et `backend/app/api/system.py`, puis régénérer les types
- [X] T043 [US4] Créer `frontend/src/app/EngineBanner.tsx`, l'indicateur de la barre d'état et le grisage des actions qui ont besoin du moteur
- [X] T044 [US4] Créer `frontend/src/features/system/AboutPanel.tsx`, affiché dans le panneau de droite

---

## Phase 7: User Story 5 - Choisir sa langue et son thème (Priority: P3)

**Goal**: français ou anglais, clair, sombre ou Windows, conservés.

**Independent Test**: contrôle 9 de `quickstart.md`.

### Tests

- [X] T045 [P] [US5] Tests dans `backend/tests/integration/test_preferences.py` : valeurs par défaut, enregistrement, fichier illisible, valeurs refusées
- [X] T046 [P] [US5] Parcours Playwright dans `frontend/e2e/preferences.spec.ts` : bascule sans rechargement, aucun texte de l'autre langue dans aucune zone, thème de Windows suivi, choix conservés sur un autre port

### Implémentation

- [X] T047 [US5] Créer `backend/app/schemas/preferences.py` (`Preferences.language`, `Preferences.theme`, `Preferences.left_panel` et `Preferences.right_panel` selon `data-model.md`), `backend/app/services/preferences.py` et `backend/app/api/preferences.py`, puis régénérer les types
- [X] T048 [US5] Créer `frontend/src/lib/preferences/`, partagé avec `SidePanel.tsx`, et `frontend/src/features/preferences/` pour ses boutons : chargement avant le premier affichage, enregistrement différé, renvoi après reconnexion, application de la langue et du thème, y compris à la vue 3D
- [X] T049 [US5] Ajouter à `frontend/src/app/AppBar.tsx` le bouton FR/EN, la bascule clair/sombre et le menu des réglages (`frontend/src/components/Menu.tsx`)

---

## Phase 8: User Story 6 - Adapter la place des panneaux (Priority: P3)

**Goal**: panneaux redimensionnables, repliables et mémorisés.

**Independent Test**: contrôle 9 de `quickstart.md`.

### Tests

- [X] T050 [P] [US6] Tests dans `frontend/src/components/SidePanel.test.tsx` : limites de largeur, clavier, repli et réouverture à la même largeur
- [X] T051 [P] [US6] Compléter `frontend/e2e/preferences.spec.ts` : largeurs et repli conservés après relance

### Implémentation

- [X] T052 [US6] Ajouter à `frontend/src/components/SidePanel.tsx` le redimensionnement à la souris et au clavier, le repli et l'enregistrement de `Preferences.left_panel` et `Preferences.right_panel` (limites selon `data-model.md`)

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T053 Passer tous les contrôles de `quickstart.md` : tests rapides et lents, ruff, mypy, typecheck, lint, `check:api`, build, e2e ; vérifier les couvertures visées par la constitution
- [X] T054 Mettre à jour la documentation : `README.md`, `CLAUDE.md` (commandes, port 8421, pièges rencontrés : Vitest échoue si le dossier courant commence par `c:` en minuscule ; délai de redimensionnement du `Canvas`, R10), `backend/CLAUDE.md`, `frontend/CLAUDE.md`, et reporter la compilation Numba dans `features/005-analyse-statique/speckit.md`
- [X] T055 Rejouer `specs/001-socle-application/quickstart.md` en entier et noter les mesures obtenues

---

## Dependencies & Execution Order

- **Phase 1 → Phase 2** : bloquantes pour toutes les user stories.
- **US1 et US2** : indépendantes l'une de l'autre après la phase 2.
- **US3** : après la phase 2. Son bouton se place dans la page « À propos » : créer celle-ci (T044) en version minimale si US3 est faite avant US4.
- **US4** : après la phase 2.
- **US5** : après US2 (barre d'application).
- **US6** : après US2 (panneaux) et US5 (préférences enregistrées).
- **Phase 9** : après toutes les stories.

### Exemples de travail en parallèle

- Phase 2 : T004 à T008 ensemble, puis T009 et T010.
- US1 : T018 et T019, puis T020 et T021.
- US2 : T025 et T026, puis T027 et T028.

## Implementation Strategy

1. Phases 1 et 2 : l'aller-retour complet fonctionne, sans soigner l'interface.
2. US1 et US2 (P1), puis **arrêt pour essai**.
3. US3 et US4 (P2), puis US5 et US6 (P3), avec un arrêt après chacune.
4. Phase 9, puis `/speckit-converge`.

## Phase 10: Convergence

**Purpose**: écarts constatés par `/speckit-converge` le 2026-12-29. Chaque tâche commence par le test qui reproduit l'écart.

- [X] T058 Interdire l'affichage de l'application dans la page d'un autre site (en-têtes `Content-Security-Policy: frame-ancestors 'none'` et `X-Frame-Options: DENY` sur toutes les réponses, dans `backend/app/core/security.py`), avec test dans `backend/tests/integration/test_security.py` : aujourd'hui, un clic détourné y lance un traitement, selon FR-006 (partial)
- [X] T059 Démarrer avec le français quand la langue enregistrée n'est pas un texte (`preferred_language` dans `backend/app/launcher/messages.py` s'arrête sur `{"language": ["en"]}`), avec test dans `backend/tests/unit/test_launcher.py`, selon le cas limite « préférences illisibles » (partial)
- [X] T060 Expliquer un échec imprévu du démarrage dans la fenêtre de commande, en français ou en anglais, avec quoi faire et sans trace technique, sous un code de sortie propre ajouté à `contracts/launcher.md` (aujourd'hui, le code 3 d'Uvicorn se confond avec « déjà lancée mais sans réponse »), dans `backend/app/launcher/cli.py` et `messages.py`, avec test : dossier du journal impossible à créer, selon FR-030 (partial)
- [X] T061 Redessiner la vue 3D dès que le contexte graphique est rendu, et afficher un message dans la zone de vue tant qu'il est perdu, dans `frontend/src/viewer/Viewer.tsx`, avec parcours dans `frontend/e2e/shell.spec.ts`, selon FR-010 et le cas limite « la vue 3D ne peut pas s'afficher » (partial)
- [X] T062 Compter `frontend/public/` parmi les sources de l'interface dans `backend/app/launcher/install_check.py`, avec test dans `backend/tests/unit/test_launcher.py`, selon plan : R11 (partial)
