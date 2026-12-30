# Tasks: Import STEP et visualisation

**Input**: documents de `/specs/002-import-step-visualisation/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: demandés pour chaque user story, écrits avant le code qu'ils vérifient.

**Format** : `[ID] [P?] [Story] Description`. `[P]` = réalisable en parallèle (fichiers différents, aucune dépendance en attente).

## Phase 1: Setup

**Purpose**: dépendances installées et figées.

- [X] T001 Ajouter `build123d`, `nanocct` et `numpy` aux dépendances de `backend/pyproject.toml`, les installer dans `backend/.venv` et régénérer `backend/requirements.lock` avec leurs dépendances indirectes, sans changer les versions déjà figées
- [X] T002 [P] Ajouter `three-mesh-bvh` 0.8.3 à `frontend/package.json` et `package-lock.json`, en vérifiant qu'une seule copie est installée

---

## Phase 2: Foundational

**Purpose**: pièces de test et fin de traitement contrôlée par le serveur. Bloque toutes les user stories.

- [X] T003 Créer `backend/tests/fixtures/make_parts.py`, utilisable en ligne de commande et par une fixture pytest de session dans `backend/tests/conftest.py` : `drilled_block` (perçages traversants, borgne, fraisé, lamé), `bracket` (équerre), `fillets` (congés, bossage rond, rainure), `split_holes` (demi-cylindres), `clevis` (deux perçages alignés de même diamètre séparés par un vide), `two_solids`, `open_shell`, `inches`, `huge`, `tiny`, `plate_200` (200 faces), et des fichiers `text`, `empty` et `truncated` (R16 de `research.md`)
- [X] T004 [P] Tests dans `backend/tests/integration/test_jobs_lifecycle.py` : la fonction de fin de traitement est appelée une seule fois, avec l'état final, avant que cet état soit visible ; succès, échec, annulation en attente, coopérative et forcée, processus tué ; une erreur dans cette fonction donne `failed` sans arrêter le gestionnaire
- [X] T005 Ajouter cette fonction de fin à `JobManager.submit` dans `backend/app/jobs/manager.py`, selon R11 de `research.md`
- [X] T006 [P] Créer `backend/engine/geometry/kernel.py` : noyau muet (R2 de `research.md`), avec son test dans `backend/tests/unit/test_step_reader.py` (aucun octet sur les sorties du processus pour un fichier abîmé)

**Checkpoint**: le socle accepte des traitements dont le serveur traite le résultat.

---

## Phase 3: User Story 1 - Importer une pièce et la voir (Priority: P1) 🎯 MVP

**Goal**: importer un STEP, voir la pièce fidèle et cadrée, ou comprendre pourquoi c'est impossible.

**Independent Test**: contrôles 1 à 11 de `quickstart.md`.

### Tests

- [X] T007 [P] [US1] Tests dans `backend/tests/unit/test_step_reader.py` : unité et taille de chaque pièce, noms et positions des solides, y compris dans un assemblage imbriqué ; fichiers `text`, `empty`, `truncated` et `open_shell` refusés avec le bon code ; formes ignorées signalées
- [X] T008 [P] [US1] Tests dans `backend/tests/unit/test_faces.py` et `test_holes.py` : type, aire, centre et direction ; même numérotation entre deux lectures ; perçages traversants, borgnes, fraisés, lamés, en demi-cylindres ; congés, rainure et bossage écartés ; chape comptée comme deux perçages ; diamètre à 0,01 mm près (SC-003, SC-006)
- [X] T009 [P] [US1] Tests dans `backend/tests/unit/test_tessellation.py` : plages contiguës sans recouvrement, maillage étanche, normales sortantes et unitaires, volume du maillage proche du volume exact, écart sous 0,05 mm, coutures absentes des arêtes, format binaire de `contracts/mesh.md`
- [X] T010 [P] [US1] Tests dans `backend/tests/integration/test_model_import.py` : import complet par l'API, formats refusés, fichier trop gros, occupé, fichier abîmé puis import valable, choix d'un solide, renoncement, correction d'unité (y compris sur un solide choisi, et refusée si l'unité est inconnue), `model_changed`, pièce précédente intacte après échec et annulation, `model_revision` dans le flux, séance vidée au démarrage, `POST /api/jobs` limité à `demo`
- [X] T011 [P] [US1] Tests Vitest dans `frontend/src/viewer/ranges.test.ts` (triangle vers plage, sommets d'une plage) et `partGeometry.test.ts` (lecture du format binaire), `frontend/src/lib/model/files.test.ts` (extensions, majuscules, conseils), `frontend/src/lib/format/format.test.ts` (dimensions et volume en `fr` et `en`), `frontend/src/app/steps.test.ts` (infobulle d'Étude quand une pièce est importée)
- [X] T012 [P] [US1] Parcours Playwright dans `frontend/e2e/model.spec.ts`, avec les pièces générées par `frontend/e2e/parts.ts` : import par bouton et par dépôt, dépôt à côté de la vue, cadrage, trois modes, STL refusé, fichier abîmé puis import valable, deux solides (survol des deux côtés, OK, Annuler), unité douteuse, annulation, rechargement, second onglet, moteur arrêté, aucun texte français une fois passé en anglais avec une pièce affichée

### Implémentation : moteur

- [X] T013 [US1] Créer `backend/engine/geometry/step_reader.py` : état et unité du fichier, solides fermés avec leur nom, formes ignorées, agrandissement (R1, R3, R4 de `research.md`)
- [X] T014 [P] [US1] Créer `backend/engine/geometry/faces.py` : `Face.kind`, `Face.area_mm2`, `Face.center`, `Face.direction` et `Face.radius_mm` selon `data-model.md` (R6 de `research.md`)
- [X] T015 [US1] Créer `backend/engine/geometry/holes.py` : `Hole.faces`, `Hole.diameter_mm`, `Hole.axis`, `Hole.center` et `Hole.length_mm` selon `data-model.md` (R7 de `research.md`)
- [X] T016 [US1] Créer `backend/engine/geometry/tessellation.py` : maillage fusionné, `MeshRange.first_triangle`, `MeshRange.triangle_count`, `MeshRange.first_vertex` et `MeshRange.vertex_count` selon `data-model.md`, arêtes sans coutures, écriture binaire (R5 et R9 de `research.md`)
- [X] T017 [US1] Créer `backend/engine/geometry/importing.py` : traitement `import_step(ctx, folder, solid_index, unit)` avec étapes et points d'arrêt, qui écrit `mesh.bin` et `description.json` pour une pièce ou pour un choix de solide

### Implémentation : API

- [X] T018 [US1] Créer `backend/app/schemas/model.py` selon `data-model.md` : `Part.id`, `Part.file_name`, `Part.size_mm`, `Part.origin_mm`, `Part.volume_mm3`, `Part.unit`, `Part.is_size_doubtful`, `Part.has_ignored_shapes`, `Part.faces`, `Part.holes`, `SolidChoice.id`, `SolidChoice.file_name`, `SolidChoice.origin_mm`, `SolidChoice.solids`, `SolidCandidate.index`, `SolidCandidate.name`, `SolidCandidate.size_mm`, `SolidCandidate.volume_mm3`, `SolidCandidate.mesh`, `ModelState.part` et `ModelState.choice` ; compléter `JobKind`, `JobStage`, `EngineEvent.model_revision` et `ErrorCode` dans `backend/app/schemas/jobs.py` et `common.py` ; ajouter `import_step` à `backend/app/jobs/registry.py`
- [X] T019 [US1] Créer `backend/app/services/model_store.py` : dossier de séance vidé au démarrage, installation, renoncement, révision, contrôle des identifiants, rang du solide importé (R10 et R11 de `research.md`)
- [X] T020 [US1] Créer `backend/app/api/model.py` selon `contracts/api.md`, le brancher dans `backend/app/main.py`, `dependencies.py` et `events.py`, puis régénérer les types du frontend

### Implémentation : interface

- [X] T021 [P] [US1] Créer `frontend/src/lib/model/` : `useModel.ts` (relecture quand `model_revision` ou `instance_id` change), `files.ts` (extensions acceptées et conseils), `importStore.ts` (envoi, refus), `useImportBlock.ts` (raison d'un bouton grisé) ; compléter `frontend/src/lib/api/client.ts` et `frontend/src/lib/format/index.ts`
- [X] T022 [P] [US1] Créer `frontend/src/viewer/ranges.ts`, `partGeometry.ts` (lecture binaire, géométrie, arbre de recherche, libération), `useShownPart.ts` et `pickStore.ts` ; ajouter le mode d'affichage à `viewerStore.ts` ; ajouter les couleurs de la matière, des arêtes et du survol à `frontend/src/index.css` et `themeColors.ts`
- [X] T023 [US1] Créer `frontend/src/viewer/PartView.tsx` (matière, arêtes, trois modes, survol et clic d'une plage) et l'ajouter à `Viewer.tsx` avec son éclairage ; cadrage sur le contenu et distances adaptées dans `cameraController.ts` (R13 et R15 de `research.md`)
- [X] T024 [US1] Créer `frontend/src/components/Notice.tsx` et, dans `frontend/src/features/model/`, `ImportButton.tsx`, `DropZone.tsx`, `ImportNotice.tsx` et `UnitNotice.tsx`
- [X] T025 [US1] Créer `frontend/src/features/model/SolidChoicePanel.tsx` (liste reliée à la vue, OK, Annuler, Entrée, Échap) et `PartInfo.tsx`
- [X] T026 [US1] Assembler dans `frontend/src/app/` : `App.tsx`, `Ribbon.tsx` (import, modes d'affichage), `BrowserPanel.tsx`, `PropertiesPanel.tsx`, `steps.ts` et `StepTabs.tsx` ; adapter la fin d'un import dans `frontend/src/features/jobs/JobProgress.tsx` ; compléter `fr.json` et `en.json`
- [X] T027 [US1] Contrôler sur captures d'écran, en clair et en sombre, chaque pièce de test et chaque message ; mesurer SC-002 avec `plate_200`

**Checkpoint**: la pièce s'importe et s'affiche. Arrêt pour essai par l'utilisateur, avec une vraie pièce de Fusion.

---

## Phase 4: User Story 2 - Désigner des faces et des perçages (Priority: P2)

**Goal**: survoler, cliquer, ajouter, lire ce qui est choisi, dans la vue comme dans la liste.

**Independent Test**: contrôles 12 et 13 de `quickstart.md`.

### Tests

- [X] T028 [P] [US2] Tests Vitest dans `frontend/src/lib/model/selection.test.ts` : clic, Ctrl + clic, perçage entier, vidage, nombre d'éléments et aire totale, groupes par diamètre à 0,01 mm près
- [X] T029 [P] [US2] Tests dans `frontend/src/features/model/SelectionInfo.test.tsx` et `HoleList.test.tsx` : plan, cylindre, autre, perçage, plusieurs éléments, pièce sans perçage, liste et vue synchronisées
- [X] T030 [P] [US2] Parcours Playwright dans `frontend/e2e/selection.spec.ts` : clic sur un perçage de 5 mm et diamètre affiché, demi-cylindres pris ensemble, Ctrl + clic, Échap, clic dans le vide, navigation sans effet sur la sélection, clic sur le cube de vue sans effet, liste vers vue et vue vers liste, moteur arrêté

### Implémentation

- [X] T031 [US2] Créer `frontend/src/lib/model/selection.ts` : éléments désignés (face ou perçage entier), règles de clic, regroupement selon `Hole.diameter_mm` et `Hole.faces` de `data-model.md`
- [X] T032 [US2] Relier `frontend/src/viewer/PartView.tsx` et `NavigationBar.tsx` à la sélection : seuil de mouvement, clic ignoré dans un mode de navigation, Échap
- [X] T033 [P] [US2] Créer `frontend/src/features/model/SelectionInfo.tsx` et l'afficher dans `PropertiesPanel.tsx`
- [X] T034 [P] [US2] Créer `frontend/src/features/model/HoleList.tsx` et l'afficher dans `BrowserPanel.tsx`
- [X] T035 [US2] Mesurer la fluidité avec 500 000 triangles, survol compris (SC-007, SC-008), dans `frontend/e2e/selection.spec.ts`

**Checkpoint**: chaque face se désigne. Arrêt pour essai.

---

## Phase 5: User Story 3 - Regarder à l'intérieur avec un plan de coupe (Priority: P3)

**Goal**: couper la vue selon X, Y ou Z, sans toucher à la pièce.

**Independent Test**: contrôle 14 de `quickstart.md`.

### Tests

- [X] T036 [P] [US3] Tests Vitest dans `frontend/src/viewer/section.test.ts` : étendue par axe, plan et côté, impact masqué écarté, clic sur la matière tranchée sans effet
- [X] T037 [P] [US3] Parcours Playwright dans `frontend/e2e/section.spec.ts` : activer, changer d'axe, déplacer, inverser, sélectionner le fond du perçage borgne, désactiver, mesures inchangées

### Implémentation

- [X] T038 [US3] Créer `frontend/src/viewer/section.ts` et `SectionPlane.tsx` : découpe et matière tranchée pleine (R14 de `research.md`), branchés dans `PartView.tsx` et `Viewer.tsx`
- [X] T039 [US3] Créer `frontend/src/features/model/SectionPanel.tsx` (axe, curseur et valeur en mm, inverser, fermer) et son bouton dans `Ribbon.tsx`

**Checkpoint**: l'intérieur de la pièce est visible. Arrêt pour essai.

---

## Phase 6: User Story 4 - Étendre une sélection (Priority: P3)

**Goal**: semblables et tangentes en un clic.

**Independent Test**: contrôle 15 de `quickstart.md`.

### Tests

- [X] T040 [P] [US4] Tests dans `backend/tests/unit/test_faces.py` : voisines tangentes de `fillets` et de `split_holes`, aucune sur un bloc simple, relation symétrique
- [X] T041 [P] [US4] Tests Vitest dans `frontend/src/lib/model/selection.test.ts` : semblables, tangentes de proche en proche, sélection inchangée, actions indisponibles avec leur raison
- [X] T042 [P] [US4] Parcours Playwright dans `frontend/e2e/selection.spec.ts` : les deux actions depuis les propriétés et au clic droit

### Implémentation

- [X] T043 [US4] Calculer `Face.smooth_neighbours` selon `data-model.md` dans `backend/engine/geometry/faces.py` (R8 de `research.md`), l'ajouter à `backend/app/schemas/model.py` et régénérer les types
- [X] T044 [US4] Ajouter les deux extensions à `frontend/src/lib/model/selection.ts`
- [X] T045 [US4] Créer `frontend/src/components/ContextMenu.tsx`, puis proposer les deux actions dans `SelectionInfo.tsx` et au clic droit dans la vue

**Checkpoint**: toutes les stories fonctionnent.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T046 Passer tous les contrôles automatiques : tests rapides (moins de 60 s) et lents, ruff, mypy, typecheck, lint, tests de l'interface, `check:api`, build, e2e ; vérifier les couvertures visées par la constitution
- [X] T047 Mettre à jour la documentation : `README.md`, `CLAUDE.md` (pièges : l'algorithme de maillage Delabella oublie des faces sans le dire, noyau muet, `import_step` sans erreur sur un fichier abîmé), `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `docs/etude-technique.md`
- [X] T048 Rejouer `specs/002-import-step-visualisation/quickstart.md` en entier et y noter les mesures obtenues

---

## Dependencies & Execution Order

- **Phase 1 → Phase 2** : bloquantes pour toutes les user stories.
- **US1** : après la phase 2. Moteur (T013 à T017), puis API (T018 à T020), puis interface (T021 à T026).
- **US2** : après US1 (pièce affichée).
- **US3** : après US1. Son test de sélection demande US2.
- **US4** : après US2 (sélection).
- **Phase 7** : après toutes les stories.

### Exemples de travail en parallèle

- US1 : T007 à T012 ensemble ; T014 avec T013 ; T021 et T022.
- US2 : T028 à T030 ; T033 et T034.
- US3 et US4 : indépendantes l'une de l'autre après US2.

## Implementation Strategy

1. Phases 1 et 2, puis US1 : une vraie pièce s'affiche. **Arrêt pour essai.**
2. US2, puis **arrêt pour essai**.
3. US3, puis US4, avec un arrêt après chacune.
4. Phase 7, puis `/speckit-converge`.

## Phase 8: Convergence

- [X] T049 Faire dire au message `no_closed_solid` de `frontend/src/i18n/fr.json` et `en.json` les causes possibles et leur remède : pièce ouverte à coudre ou à épaissir, fichier abîmé ou incomplet à exporter de nouveau, esquisse seule à transformer en corps ; ajouter un fichier abîmé mais encore lisible et un fichier d'esquisse à `backend/tests/fixtures/make_parts.py`, avec leur contrôle dans `backend/tests/unit/test_step_reader.py` et `frontend/e2e/model.spec.ts` per FR-011, FR-006, plan: R1 (partial)
- [X] T050 Dans `frontend/src/lib/model/importStore.ts`, ne plus tenir pour lu l'échec d'un import encore en cours quand un autre fichier est refusé ou que ce refus est fermé : la raison de l'échec doit s'afficher à la fin de l'import ; test dans `importStore.test.ts` per FR-011 (partial)
- [X] T051 Pendant le choix d'un solide, faire quitter d'abord le mode de navigation par Échap, puis seulement renoncer au choix, dans `frontend/src/viewer/NavigationBar.tsx` et `frontend/src/features/model/SolidChoicePanel.tsx` ; test dans `frontend/e2e/model.spec.ts` per plan: R13 (partial)
- [X] T052 Écrire selon la langue les nombres de la grille (`frontend/src/viewer/GroundGrid.tsx`) et son pas dans la barre d'état (`frontend/src/app/StatusBar.tsx`), avec `formatNumber` ; test Vitest du texte d'une graduation de 5 000 mm en français et en anglais per FR-031 (partial)

## Phase 9: Convergence

- [X] T053 Refuser avec `step_unreadable`, au lieu de l'erreur inattendue `job_failed`, un fichier abîmé dont une face a une aire nulle ou négative : contrôle dans `backend/engine/geometry/importing.py`, avant d'écrire la description ; fichier abîmé de ce type dans `backend/tests/fixtures/make_parts.py`, avec son test dans `backend/tests/integration/test_model_import.py` per FR-011, SC-004 (partial)
- [X] T054 Refuser de la même façon une pièce dont une face a une aire exacte très différente de celle de ses triangles : son volume et ses aires sont faux, et rien ne le dit aujourd'hui. Seuil à placer entre 3 % (pire écart mesuré sur des pièces saines) et 27 % (plus petit écart qui trahit un fichier abîmé), sans refuser une pièce saine pour une face minuscule ; tests sur un fichier abîmé et sur toutes les pièces saines dans `backend/tests/unit/test_tessellation.py` per SC-004, SC-001, Constitution II (partial)

## Phase 10: Convergence

- [X] T055 Refuser avec `step_unreadable`, avant de le confier au noyau, un fichier abîmé où un même numéro d'entité (`#123=`) est défini deux fois : le noyau entre parfois dans une lecture sans fin, et aucun message ne s'affiche. Contrôle dans `backend/engine/geometry/step_reader.py`, sans compter ce qui est écrit dans les textes et les commentaires du fichier, en moins de 0,5 s pour 10 Mo ; fichier de ce type dans `backend/tests/fixtures/make_parts.py`, avec son test dans `backend/tests/unit/test_step_reader.py` per SC-004, FR-011 (partial)

## Phase 11: Convergence

- [X] T056 Refuser avec `step_unreadable` une pièce dont le maillage n'est pas fermé, c'est-à-dire dont une arête de triangle n'a pas de voisine : la vue montre un trou, et rien ne le dit aujourd'hui. Constaté sur `bracket` privé d'une seule ligne `EDGE_CURVE` : une face perd un coin, soit 7,4 % de son aire, sous le seuil de 10 % de `_check_areas`. Contrôle dans `backend/engine/geometry/importing.py` et `tessellation.py`, en moins de 0,1 s pour 490 faces ; ne pas refuser une pièce saine dont le mailleur a laissé une face sans triangle ; fichier de ce type dans `backend/tests/fixtures/make_parts.py`, tests sur ce fichier et sur toutes les pièces saines dans `backend/tests/unit/test_importing.py` ; corriger « 15 % au moins » dans R1 de `research.md` et dans le commentaire de `WRONG_AREA` per SC-004, FR-014 (partial)
- [X] T057 Ne plus tenir pour un solide fermé, dans `_is_closed` de `backend/engine/geometry/step_reader.py`, une forme au volume négligeable devant son aire : deux surfaces superposées donnent un volume de 4e-12 mm³, positif par simple bruit d'arrondi, et la pièce s'importe à 0 cm³. Seuil très en dessous de toute épaisseur réelle, sans refuser une tôle de 0,01 mm ; tests dans `backend/tests/unit/test_step_reader.py` per FR-004, plan: R3 (partial)

## Phase 12: Convergence

- [X] T058 Faire dire au message `model.info.ignored` de `frontend/src/i18n/fr.json` et `en.json` que ce qui a été ignoré peut aussi être un solide incomplet, et que, s'il manque une partie de la pièce, le fichier est sans doute abîmé et à exporter de nouveau depuis Fusion. Constaté sur `NewPlate` privé d'une seule ligne : l'un des deux solides disparaît, sans choix proposé, et le message ne parle que de surfaces ou de courbes. Ajouter à `backend/tests/fixtures/make_parts.py` un fichier à deux solides dont l'un est abîmé, avec son test dans `backend/tests/unit/test_step_reader.py` (un seul solide, formes ignorées signalées) et dans `frontend/e2e/model.spec.ts` (message affiché) per SC-004, FR-011 (partial)
