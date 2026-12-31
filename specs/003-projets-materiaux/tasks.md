# Tasks: Projets et matériaux

**Input**: documents de `/specs/003-projets-materiaux/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: demandés pour chaque user story, écrits avant le code qu'ils vérifient.

**Format** : `[ID] [P?] [Story] Description`. `[P]` = réalisable en parallèle (fichiers différents, aucune dépendance en attente).

## Phase 1: Setup

**Purpose**: dépendance installée et figée, essais isolés des données de l'utilisateur.

- [X] T001 Ajouter `send2trash` 2.2.0 et `types-send2trash` à `backend/pyproject.toml`, les installer dans `backend/.venv` et les ajouter à `backend/requirements.lock` sans changer les versions déjà figées
- [X] T002 Ajouter à `Settings` (`backend/app/core/config.py`) l'emplacement par défaut des projets : sous-dossier `projects` si `GENERATIVEFLOW_DATA_DIR` est défini, sinon le dossier Documents réel lu par `backend/app/core/windows.py` (R6 de `research.md`) ; tests dans `backend/tests/unit/test_windows.py` ; donner un dossier temporaire à toutes les fixtures de `backend/tests/conftest.py`, pour qu'aucun test n'écrive dans les Documents

---

## Phase 2: Foundational

**Purpose**: format du projet et écriture sûre. Bloque toutes les user stories.

- [X] T003 [P] Tests dans `backend/tests/unit/test_files.py` : écriture interrompue à chaque étape (fichier temporaire à moitié écrit, arrêt avant le remplacement), qui laisse l'ancien contenu lisible ; écriture forcée sur le disque avant le remplacement ; dossier disparu, qui n'est pas recréé quand on le demande
- [X] T004 Compléter `write_atomically` dans `backend/app/core/files.py` (R2 de `research.md`), et en extraire l'attente d'un fichier retenu, réutilisée pour renommer un dossier
- [X] T005 [P] Créer `backend/app/schemas/material.py` (`Material` et ses bornes de refus) et `backend/app/schemas/project.py` : `ProjectFile.schema_version`, `ProjectFile.app_version`, `ProjectFile.modified_at`, `ProjectFile.note`, `ProjectFile.model`, `ProjectFile.study`, `ModelSource.file_name`, `ModelSource.solid_index`, `ModelSource.unit`, `Study.material`, `ProjectContent.note`, `ProjectContent.study`, `ProjectSummary.name`, `ProjectSummary.state`, `ProjectSummary.has_previous`, `ProjectSummary.modified_at`, `ProjectSummary.note`, `ProjectSummary.thumbnail`, `ProjectList.folder`, `ProjectList.is_default_folder`, `ProjectList.problem`, `ProjectList.projects`, `OpenProject.id`, `OpenProject.name`, `OpenProject.revision`, `OpenProject.content` et `OpenProject.needs_thumbnail`, selon `data-model.md` ; `Material.name`, `Material.young_modulus_mpa`, `Material.poisson_ratio`, `Material.tensile_strength_mpa`, `Material.layer_strength_percent`, `Material.density_g_cm3` et `Material.note`, selon `data-model.md` ; valeurs de départ de PLA et PETG dans `backend/app/services/materials.py`
- [X] T006 [P] Ajouter les codes d'erreur de `data-model.md` à `backend/app/schemas/common.py`, leurs textes à `frontend/src/i18n/fr.json` et `en.json`, et faire garder par `JobManager._end` (`backend/app/jobs/manager.py`) le code d'une `AppError` levée à la fin d'un traitement, avec son test dans `backend/tests/integration/test_jobs_lifecycle.py` (R3 de `research.md`)

**Checkpoint**: le contenu d'un projet est défini et s'écrit sans risque.

---

## Phase 3: User Story 1 - Enregistrer et rouvrir un projet (Priority: P1) 🎯 MVP

**Goal**: importer crée un projet, tout s'enregistre seul, l'accueil liste et rouvre les projets.

**Independent Test**: contrôles 1 à 7 de `quickstart.md`.

### Tests

- [X] T007 [P] [US1] Tests dans `backend/tests/unit/test_project_names.py` : chaque raison de refus (R4 de `research.md`), nom proche et libre à l'import (accents, nom réservé, trop long, caractères interdits, nom déjà pris, majuscules)
- [X] T008 [P] [US1] Tests dans `backend/tests/unit/test_project_folder.py` : fichier vide, coupé, modifié à la main, absent, pièce absente, version plus récente, dossiers étrangers ignorés et intacts, tri, noms qui sortent du dossier (`..`, chemin absolu), création interrompue sans projet visible, dossier de travail effacé à la création suivante, `project.previous.json`, disque plein, dossier disparu, dossier renommé à la main, 100 projets lus en moins de 0,5 s
- [X] T009 [P] [US1] Créer `backend/tests/fixtures/project_v1.json` à partir de l'exemple de `contracts/project-folder.md`, et tester dans `backend/tests/unit/test_project_versions.py` : sa lecture, l'application qui écrit exactement les mêmes champs, la mise à jour d'une fausse version ancienne en mémoire puis à l'ouverture, l'ancien fichier gardé, une mise à jour qui échoue sans rien modifier
- [X] T010 [P] [US1] Tests dans `backend/tests/integration/test_workspace.py`, avec le vrai processus de calcul : import qui crée et ouvre un projet, second import, échec, annulation et choix en attente sans aucun dossier, solide et unité retrouvés à l'ouverture, original supprimé, mêmes faces et perçages, dossier copié, ouverture échouée ou annulée qui garde le projet précédent, fermeture, `project_revision` dans le flux, révision périmée refusée, contenu écrit pendant un traitement, dossier supprimé pendant que le projet est ouvert, disque plein à la création ; et dans `test_launch.py` (`slow`), la vraie application tuée plusieurs fois pendant une suite d'enregistrements, puis relancée : le projet se rouvre à chaque fois (SC-002)
- [X] T011 [P] [US1] Tests Vitest dans `frontend/src/lib/project/sync.test.ts` : envoi 1 s après le premier changement même pendant une saisie continue, envoi immédiat avant une action et quand la page est masquée, nouvel essai après un échec, état du serveur repris après `project_changed`, changement d'un autre onglet
- [X] T012 [P] [US1] Tests Vitest dans `frontend/src/features/projects/Home.test.tsx` et `SaveStatus.test.tsx` : accueil vide, liste, projet endommagé ou trop récent expliqué et impossible à ouvrir, emplacement inaccessible, traitement en cours, les trois états de l'enregistrement
- [X] T013 [P] [US1] Adapter `frontend/e2e/fixtures.ts` et `parts.ts` à l'accueil (un projet ouvert avant les parcours qui ont besoin de la vue 3D), et créer `frontend/e2e/projects.spec.ts` : premier lancement, import par bouton et par dépôt depuis l'accueil, note, application tuée puis relancée, réouverture en deux clics, retour à l'accueil, projets endommagés, dossier copié à la main, second onglet, rechargement, aucun texte français une fois passé en anglais

### Implémentation : API

- [X] T014 [P] [US1] Créer `backend/app/services/project_names.py` (R4 de `research.md`)
- [X] T015 [P] [US1] Créer `backend/app/services/project_versions.py` : lecture d'un `project.json` de n'importe quelle version, avec `ProjectFile.schema_version` de `data-model.md` (R14 de `research.md`)
- [X] T016 [US1] Créer `backend/app/services/project_folder.py` : liste, lecture, création par dossier de travail, enregistrement avec copie précédente, selon `contracts/project-folder.md` (R2, R3 et R5 de `research.md`)
- [X] T017 [US1] Créer `backend/app/services/workspace.py` : projet ouvert, création, ouverture, fermeture, enregistrement du contenu avec `OpenProject.revision` de `data-model.md`, mise à jour d'un ancien fichier seulement quand l'ouverture a réussi, sans jamais tenir son verrou en appelant `JobManager` (R8 de `research.md`)
- [X] T018 [US1] Relier `backend/app/services/model_store.py` à `workspace.py` : chaque lecture dit ce que devient le projet, juste avant l'installation de la pièce ; ajouter la lecture d'un projet et la fermeture ; ajouter `open_project` à `JobKind` et à `backend/app/jobs/registry.py` (R1 de `research.md`)
- [X] T019 [US1] Créer `backend/app/api/projects.py` (liste, ouvrir, montrer le dossier) et `backend/app/api/project.py` (lire, contenu, fermer) selon `contracts/api.md` ; ajouter `EngineEvent.project_revision` de `data-model.md` ; les brancher dans `main.py`, `dependencies.py` et `events.py`, puis régénérer les types du frontend

### Implémentation : interface

- [X] T020 [P] [US1] Créer `frontend/src/lib/project/` : `projectStore.ts` (contenu, état de l'enregistrement), `sync.ts` (R9 de `research.md`), `useProjects.ts` (liste et projet ouvert, relus selon `project_revision` et au retour sur la fenêtre), `actions.ts` (ouvrir, fermer, après l'envoi des changements en attente) ; compléter `lib/api/client.ts` et `lib/format/index.ts` (dates)
- [X] T021 [US1] Créer `frontend/src/features/projects/Home.tsx` et `ProjectCard.tsx` : liste, premier lancement, import, projets impossibles à ouvrir avec leur explication, accès au dossier des projets
- [X] T022 [P] [US1] Créer dans `frontend/src/features/projects/` : `ProjectMenu.tsx` (nom du projet, retour à l'accueil, dossier), `NoteField.tsx` et `SaveStatus.tsx`
- [X] T023 [US1] Séparer `frontend/src/app/App.tsx` en accueil et `Workspace.tsx` ; ajouter le menu à `AppBar.tsx`, l'état de l'enregistrement à `StatusBar.tsx`, la note à `PropertiesPanel.tsx` ; adapter `features/model/ImportNotice.tsx` et `features/jobs/JobProgress.tsx` à une ouverture de projet ; compléter `fr.json` et `en.json`
- [X] T024 [US1] Contrôler sur captures d'écran, en clair et en sombre, l'accueil vide, avec des projets et avec des projets endommagés, puis l'espace de travail ; mesurer SC-005 avec `plate_500`

**Checkpoint**: le travail est retrouvé d'une séance à l'autre. Arrêt pour essai par l'utilisateur.

---

## Phase 4: User Story 2 - Régler ses matières (Priority: P2)

**Goal**: une bibliothèque modifiable, et une matière par projet qui ne change pas toute seule.

**Independent Test**: contrôle 11 de `quickstart.md`.

### Tests

- [X] T025 [P] [US2] Tests dans `backend/tests/unit/test_materials.py` et `backend/tests/integration/test_materials_api.py` : valeurs de départ, création, modification, copie, suppression, retour aux valeurs de départ, nom déjà pris sans tenir compte des majuscules, PLA et PETG ni renommés ni supprimés, valeurs impossibles, infinies ou absentes, fichier abîmé mis de côté et signalé
- [X] T026 [P] [US2] Tests Vitest dans `frontend/src/lib/material/limits.test.ts` (module en GPa, masse volumique en kg/m³, fraction au lieu d'un pourcentage, TPU accepté), `comparison.test.ts` (écart, matière absente, note ignorée), `frontend/src/components/NumberField.test.tsx` (virgule, point, espaces, texte refusé) et `frontend/src/features/materials/MaterialForm.test.tsx`
- [X] T027 [P] [US2] Parcours Playwright dans `frontend/e2e/materials.spec.ts` : modifier le PLA, avertissement d'unité, valeur refusée, créer, dupliquer, supprimer, valeurs gardées après un redémarrage, projet inchangé puis mis à jour à la demande, matière supprimée encore utilisée par un projet, aucun texte français une fois passé en anglais

### Implémentation

- [X] T028 [US2] Compléter `backend/app/services/materials.py` : `MaterialLibrary.materials`, `MaterialLibrary.was_reset`, `LibraryMaterial.is_builtin` et `LibraryMaterial.is_modified` selon `data-model.md` (R11 de `research.md`) ; créer `backend/app/api/materials.py` selon `contracts/api.md` et régénérer les types
- [X] T029 [P] [US2] Créer `frontend/src/components/NumberField.tsx` et la lecture des nombres dans `frontend/src/lib/format/index.ts`
- [X] T030 [P] [US2] Créer `frontend/src/lib/material/` : `useMaterials.ts`, `limits.ts` (bornes d'avertissement de chaque champ de `Material` dans `data-model.md`), `comparison.ts`
- [X] T031 [US2] Créer `frontend/src/features/materials/MaterialsPanel.tsx` et `MaterialForm.tsx` (panneau de droite, OK, Annuler, Entrée, Échap), ouverts depuis l'icône des paramètres de `features/preferences/PreferenceButtons.tsx`, sur l'accueil comme dans un projet
- [X] T032 [US2] Créer `frontend/src/features/materials/StudyMaterial.tsx` (choix, valeurs utilisées, écart et reprise) et l'afficher dans `app/PropertiesPanel.tsx`
- [X] T033 [US2] Contrôler sur captures d'écran la bibliothèque, le formulaire avec avertissement et refus, et l'écart signalé, en clair et en sombre

**Checkpoint**: PLA et PETG sont réglables. Arrêt pour essai.

---

## Phase 5: User Story 3 - Ranger ses projets (Priority: P2)

**Goal**: renommer, dupliquer, supprimer sans risque, et choisir l'emplacement.

**Independent Test**: contrôles 8 à 10 et 13 de `quickstart.md`.

**Fait en avance** : le choix de l'emplacement (tests, serveur, `LocationPanel.tsx`), demandé après le premier essai, car Windows bloquait l'écriture dans les Documents. Ses tests sont dans `backend/tests/integration/test_projects_location.py`.

### Tests

- [X] T034 [P] [US3] Tests dans `backend/tests/integration/test_projects.py` : renommer (fermé, ouvert, majuscules seules, dossier utilisé par un autre programme), dupliquer (contenu identique, copie indépendante, projet endommagé refusé), supprimer (corbeille remplacée par un dossier, projet ouvert, disque sans corbeille, corbeille désactivée, fichier retenu), pendant un traitement, changer d'emplacement (relatif, inexistant, fichier, protégé, retour au défaut, projets intacts)
- [X] T035 [P] [US3] Parcours Playwright dans `frontend/e2e/projects.spec.ts` : renommer avec chaque refus, dupliquer, supprimer et renoncer, sur l'accueil et depuis le menu « Projet », changer d'emplacement, aucun texte français une fois passé en anglais

### Implémentation

- [X] T036 [US3] Compléter `backend/app/core/windows.py` (disque avec corbeille active, R7 de `research.md`), `project_folder.py` et `workspace.py` : renommer, dupliquer, supprimer, changer d'emplacement ; routes dans `backend/app/api/projects.py` selon `contracts/api.md` ; régénérer les types
- [X] T037 [P] [US3] Créer `frontend/src/components/Dialog.tsx`, puis `RenameDialog.tsx` et `DeleteDialog.tsx` dans `frontend/src/features/projects/`, avec leurs tests
- [X] T038 [US3] Ajouter ces actions à `ProjectCard.tsx` et `ProjectMenu.tsx`, grisées avec leur raison ; créer `LocationPanel.tsx`, ouvert depuis l'icône des paramètres, qui dit que les projets existants ne sont pas déplacés

**Checkpoint**: l'accueil se range sans passer par l'explorateur. Arrêt pour essai.

---

## Phase 6: User Story 4 - Annuler et rétablir (Priority: P3)

**Goal**: revenir sur chaque modification de l'étude.

**Independent Test**: contrôle 12 de `quickstart.md`.

### Tests

- [X] T039 [P] [US4] Tests Vitest dans `frontend/src/lib/project/history.test.ts` : 50 changements annulés puis rétablis, nouvelle modification après une annulation, limite de 100, note hors de l'historique, vidage à l'ouverture et après un changement venu d'un autre onglet, état annulé enregistré
- [X] T040 [P] [US4] Parcours Playwright dans `frontend/e2e/undo.spec.ts` : flèches et raccourcis, `Ctrl + Z` dans la note, flèches grisées, matière retrouvée après un redémarrage, infobulles en anglais

### Implémentation

- [X] T041 [US4] Ajouter l'historique à `frontend/src/lib/project/projectStore.ts` (R10 de `research.md`)
- [X] T042 [US4] Créer `frontend/src/features/projects/UndoButtons.tsx` et les raccourcis clavier, et les ajouter à `app/AppBar.tsx`

**Checkpoint**: le mécanisme est prêt pour la feature 004. Arrêt pour essai.

---

## Phase 7: User Story 5 - Reconnaître ses projets à leur image (Priority: P3)

**Goal**: une vignette de la pièce sur chaque projet.

**Independent Test**: contrôle 14 de `quickstart.md`.

### Tests

- [X] T043 [P] [US5] Tests dans `backend/tests/integration/test_thumbnails.py` : vignette reçue, servie, refusée (trop grosse, pas un PNG, mauvais projet), effacée quand l'unité change, copiée avec le projet
- [X] T044 [P] [US5] Parcours Playwright dans `frontend/e2e/projects.spec.ts` : vignette non vide et sans la grille après un import, image neutre si le fichier est abîmé, accueil avec 100 projets en moins de 2 s (`@alone`)

### Implémentation

- [X] T045 [US5] Créer `thumbnails.py`, compléter `workspace.py`, `project_folder.py`, `api/project.py` et `api/projects.py` : `OpenProject.needs_thumbnail` et `ProjectSummary.thumbnail` de `data-model.md`, réception et envoi de l'image ; régénérer les types
- [X] T046 [US5] Créer `frontend/src/viewer/thumbnail.ts` (R12 de `research.md`), l'appeler depuis `Viewer.tsx`, et afficher l'image dans `ProjectCard.tsx`

**Checkpoint**: chaque projet se reconnaît d'un coup d'œil. Arrêt pour essai.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T047 Vérifier la couverture (`engine/` 85 %, `app/` 75 %), la durée des tests rapides (moins de 60 s), `ruff`, `mypy`, `eslint`, `check:api` et tous les parcours Edge
- [X] T048 Mettre à jour la documentation : `README.md`, `CLAUDE.md` (racine, `backend/`, `frontend/`), `docs/etude-technique.md`
- [X] T049 Rejouer `quickstart.md` en entier sur une copie neuve du dépôt, y compris l'envoi réel à la corbeille et le vrai dossier Documents, et y noter les mesures

---

## Dependencies & Execution Order

- **Setup → Foundational → US1** : dans cet ordre. US1 bloque toutes les autres : elle apporte l'accueil, le projet ouvert et l'enregistrement.
- **US2** et **US3** : indépendantes l'une de l'autre.
- **US4** : après US2, qui apporte la première modification de l'étude.
- **US5** : après US1.
- **Polish** : à la fin.

Dans une user story : tests, puis API, puis types générés, puis interface.

### Parallel Example: User Story 1

```text
T007, T008, T009, T010, T011, T012, T013   tests, fichiers différents
T014, T015                                  noms et versions, indépendants
T020, T022                                  après T019
```

## Implementation Strategy

1. **MVP** : phases 1 à 3, puis arrêt pour essai. À ce stade, rien ne se perd entre deux séances.
2. **Ensuite** : une user story à la fois, avec un arrêt pour essai après chacune.
3. **Format figé dès le MVP** : `project.json` contient déjà la note et la matière. Les projets créés pendant les essais restent valables.

## Phase 9: Convergence

- [X] T050 CRITICAL Dire comment récupérer un projet dont `project.json` est illisible et qui n'a pas de `project.previous.json` : importer de nouveau le `model.step` de son dossier, dans `ProjectCard.tsx`, `fr.json` et `en.json` ; cas ajouté d'abord à `Home.test.tsx` per Constitution VI, FR-014 (partial)
- [X] T051 Signaler `projects_folder_unavailable` dans l'accueil quand l'emplacement par défaut est sur un disque ou dans un dossier Documents absent, au lieu de « Aucun projet pour l'instant », sans gêner un premier lancement où seul le dossier `GenerativeFlow` manque : `ProjectFolder.list` de `project_folder.py`, test d'abord dans `test_project_folder.py` per spec: cas limite « dossier des projets inaccessible » (partial)
- [X] T052 Garder l'emplacement choisi quand un autre programme tient `projects.json` au lancement : `read_location` de `projects_location.py` attend avec `when_free`, comme la bibliothèque de matières ; test d'abord dans `test_projects_location.py`, avec un fichier tenu puis libéré per FR-024 (partial)
- [X] T053 Ramener les accents d'un nouveau nom à une seule écriture (NFC) au renommage, comme à l'import, pour que deux noms identiques à l'œil ne coexistent pas : `project_names.py` et `ProjectFolder.rename`, test d'abord dans `test_project_folder.py` per FR-019, plan: R4 (partial)
- [X] T054 Aligner les documents sur le code : code `step_unreadable` d'une pièce qui n'est plus la même (R1 de `research.md`, `project_damaged` dans `data-model.md`), état du store dans l'interface (`data-model.md`), erreurs de l'emplacement pour `duplicate` et `show`, et d'écriture pour la vignette (`contracts/api.md`) per plan: R1, contrats (contradicts)
