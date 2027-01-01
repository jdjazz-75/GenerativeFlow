# Tasks: Définition de l'étude

**Input**: documents de `/specs/004-definition-etude/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/api.md](contracts/api.md)

**Tests**: demandés pour chaque user story, écrits avant le code qu'ils vérifient.

**Format** : `[ID] [P?] [Story] Description`. `[P]` = réalisable en parallèle (fichiers différents, aucune dépendance en attente).

## Phase 1: Setup

**Purpose**: dépendance installée et figée.

- [X] T001 Ajouter `manifold3d` 4.0.0 à `backend/pyproject.toml`, l'installer dans `backend/.venv` et l'ajouter à `backend/requirements.lock` sans changer les versions déjà figées

---

## Phase 2: Foundational

**Purpose**: format de l'étude, version 2 du projet, relecture de la pièce par le moteur. Bloque toutes les user stories.

### Tests

- [X] T002 [P] Créer `backend/tests/fixtures/project_v2.json` (tous les types d'éléments), garder `project_v1.json`, et compléter `backend/tests/unit/test_project_versions.py` : la version 1 garde sa matière et reçoit les valeurs de départ, la version 2 se relit et se réécrit avec les mêmes champs, `active_study_id` inconnu ramené à la première étude, valeurs hors bornes et vecteur nul refusés
- [X] T003 [P] Tests dans `backend/tests/unit/test_mesh_file.py` : un maillage écrit puis relu est identique, fichier coupé refusé, pièce relue de son dossier avec ses faces, ses perçages et un solide au bon volume
- [X] T004 [P] Adapter à `studies` et `active_study_id` les tests existants du projet (`backend/tests/integration/test_workspace.py`, `test_projects.py`, `backend/tests/support/samples.py`, `frontend/src/test/projects.ts`, `frontend/src/lib/project/history.test.ts`, `sync.test.ts`), et y ajouter : zones interdites mises à l'échelle et `revision` augmentée quand l'unité change, historique vidé quand la pièce change, matière de l'étude active seule modifiée

### Implémentation

- [X] T005 Créer `backend/app/schemas/study.py` selon `data-model.md` : champs communs `id` et `number` de `data-model.md` ; `Study.id`, `Study.number`, `Study.name`, `Study.material`, `Study.target_mass_percent`, `Study.supports`, `Study.load_cases`, `Study.preserved` et `Study.obstacles` de `data-model.md` ; `Support.faces`, `Support.kind` et `Support.preserved_thickness_mm` de `data-model.md` ; `LoadCase.id`, `LoadCase.number`, `LoadCase.name`, `LoadCase.weight` et `LoadCase.loads` de `data-model.md` ; `Load.faces`, `Load.force_n`, `Load.direction` et `Load.preserved_thickness_mm` de `data-model.md` ; `LoadDirection.kind`, `LoadDirection.vector` et `LoadDirection.is_reversed` de `data-model.md` ; `PreservedRegion.faces` et `PreservedRegion.thickness_mm` de `data-model.md` ; `CylinderObstacle.hole_faces`, `CylinderObstacle.is_other_side`, `CylinderObstacle.offset_mm`, `CylinderObstacle.diameter_mm` et `CylinderObstacle.length_mm` de `data-model.md` ; `BoxObstacle.center_mm` et `BoxObstacle.size_mm` de `data-model.md`
- [X] T006 Passer `backend/app/schemas/project.py` et `backend/app/services/project_versions.py` à la version 2 : `ProjectContent.studies`, `ProjectContent.active_study_id` et `ProjectFile.schema_version` de `data-model.md` (R5 de `research.md`)
- [X] T007 Adapter `backend/app/services/workspace.py` : première étude à l'import, zones interdites à l'échelle dans `change_model` (R12 de `research.md`) ; régénérer les types
- [X] T008 [P] Créer `backend/engine/geometry/mesh_file.py` (écriture reprise de `tessellation.py`, lecture) et `backend/engine/geometry/part.py` (pièce relue de son dossier, solide `manifold3d`)
- [X] T009 [P] Créer `backend/engine/study.py` : l'étude vue par le moteur, en dataclasses, N et mm ; compléter `backend/tests/unit/test_engine_boundary.py` (l'API ne charge ni NumPy ni le reste du moteur)
- [X] T010 Créer `frontend/src/lib/study/model.ts` (étude active, noms affichés, numéro suivant) et `edit.ts` (changements de l'étude active) avec leurs tests, y brancher `frontend/src/lib/project/projectStore.ts` (historique des études, R9 de `research.md`) et `frontend/src/features/materials/StudyMaterial.tsx`

**Checkpoint**: l'application marche comme avant, avec le nouveau format. Suite existante au vert.

---

## Phase 3: User Story 1 - Décrire une étude simple et savoir si elle est prête (Priority: P1) 🎯 MVP

**Goal**: fixations, un cas de charge, masse visée, liste de contrôle.

**Independent Test**: contrôles 1 à 6 et 13 à 16 de `quickstart.md` (dans 16, sans refaire 8).

### Tests

- [X] T011 [P] [US1] Créer `backend/tests/support/studies.py` : études justes et études fausses, au moins une par `CheckCode` de `data-model.md`, sur les pièces de `make_parts.py` (SC-004)
- [X] T012 [P] [US1] Tests dans `backend/tests/unit/test_layers.py` : volumes comparés à un calcul à la main (perçage, dessus de plaque, congé plus petit que l'épaisseur, bille), SC-007 ; jamais hors de la pièce ; matière commune comptée une fois ; pièce non fermée ; cylindre et boîte au bon endroit, cylindre retourné, d'après les positions attendues de `backend/tests/fixtures/obstacles.json`, créé ici
- [X] T013 [P] [US1] Tests dans `backend/tests/unit/test_movement.py` : fixation fixe, appui glissant sur un plan, dans un perçage, sur une bille, deux appuis parallèles, trois plans perpendiculaires, deux perçages, petite face sur une grande pièce, mouvement en biais
- [X] T014 [P] [US1] Créer `backend/tests/fixtures/directions.json` et le vérifier dans `backend/tests/unit/test_directions.py` et `frontend/src/lib/study/direction.test.ts` : plan, perçage, plans parallèles et opposés, perçages parallèles, orientations différentes, congé, X, Y, Z, vecteur, inversé
- [X] T015 [P] [US1] Tests dans `backend/tests/unit/test_checks.py` : chaque étude fausse donne son code, ses éléments et ses paramètres, et elle seule bloque ; aucune étude juste n'est bloquée ; zone interdite qui touche sans recouvrir, ou hors de la pièce ; face absente signalée sans masquer le reste
- [X] T016 [P] [US1] Tests dans `backend/tests/integration/test_study_checks.py`, avec le vrai processus : `StudyReport` juste, 409 après un changement de pièce, demande incorrecte refusée, demandes simultanées servies, demande remplacée abandonnée, contrôle pendant un traitement long, processus tué puis relancé, `/preserved` lisible et vide sans zone, API sous 200 ms pendant un contrôle de `plate_500`, SC-005 en `slow`
- [X] T017 [P] [US1] Tests Vitest dans `frontend/src/lib/study/` : `force.test.ts` (10 kg = 98,1 N exactement, aller-retour sans saisie, SC-002), `studyStore.test.ts` (ouverture, validation en une modification, abandon par Échap, Ctrl + Z, étape, projet fermé, faces reprises de la sélection), `checks.test.ts` (chaque code a un texte dans les deux langues, une des quatre lignes et une destination, SC-009 ; une ligne sans code est prête), `scene/arrow.test.ts` dans `frontend/src/features/study/` (longueur la plus grande et la plus petite, sens, pointe ou départ sur la face, FR-020)
- [X] T018 [P] [US1] Tests Vitest dans `frontend/src/features/study/` : `SupportTool.test.tsx` (face déjà fixée ailleurs, sans face, moteur arrêté, ce qui reste libre), `LoadTool.test.tsx` (valeur refusée, vecteur nul, choix « Dans l'axe du perçage », orientations différentes, phrase de FR-025, unité), `TargetMass.test.tsx` (masse pendant la saisie, SC-006), `StudyTree.test.tsx` (montrer, sélectionner, double-clic, supprimer), `CheckList.test.tsx` (à jour, en attente, étude prête, moteur arrêté)
- [X] T019 [P] [US1] Parcours Playwright dans `frontend/e2e/study.spec.ts` : étude de l'équerre de bout en bout, unité, directions, suppression des fixations et retour à l'outil par la liste, étape Calcul grisée avec sa raison, clic droit sur une face, Échap et Ctrl + Z avec un outil ouvert, tout retrouvé après un redémarrage (SC-003), projet de la version 1, aucun texte français une fois passé en anglais

### Implémentation : moteur

- [X] T020 [P] [US1] Créer `backend/engine/geometry/layers.py` : matière sous une face et zones interdites (R1 de `research.md`)
- [X] T021 [P] [US1] Créer `backend/engine/validation/movement.py` (R4) et `directions.py` (R6 de `research.md`)
- [X] T022 [US1] Créer `backend/engine/validation/checks.py`, une fonction par règle, puis `checking.py` : `check_study` et `preserved_mesh`, qui gardent en mémoire la dernière pièce et ses zones (R2 et R8 de `research.md`)

### Implémentation : API

- [X] T023 [US1] Ajouter à `backend/app/schemas/study.py` `StudyReport.checks`, `StudyReport.preserved_volume_mm3`, `StudyReport.available_volume_mm3`, `Check.code`, `Check.is_blocking`, `Check.elements`, `Check.params`, `Check.movements`, `Movement.kind`, `Movement.axis` et la liste fermée `CheckCode` de `data-model.md` ; créer `backend/app/services/study_checks.py` (second `JobManager`, attente, file) et `backend/app/api/study.py` selon `contracts/api.md` ; les brancher dans `main.py`, `dependencies.py` et `registry.py`
- [X] T024 [US1] Ajouter `Preferences.force_unit` de `data-model.md` à `backend/app/schemas/preferences.py` et à `frontend/src/lib/preferences/`, avec leurs tests ; régénérer les types

### Implémentation : interface

- [X] T025 [P] [US1] Créer `frontend/src/lib/study/force.ts`, `direction.ts`, `studyStore.ts`, `checks.ts` et `useStudyReport.ts` (R6, R7, R8 et R9 de `research.md`)
- [X] T026 [P] [US1] Créer `frontend/src/components/Tree.tsx` et `ChoiceField.tsx`, avec leurs tests
- [X] T027 [US1] Ouvrir l'étape Étude : `frontend/src/app/steps.ts`, `StepTabs.tsx`, `App.tsx`, `Workspace.tsx`, `Ribbon.tsx`, `BrowserPanel.tsx` et `PropertiesPanel.tsx` selon l'étape active ; déplacer `StudyMaterial` ; griser Calcul d'après la liste de contrôle
- [X] T028 [US1] Créer dans `frontend/src/features/study/` : `StudyTree.tsx`, `StudyTools.tsx`, `ToolPanel.tsx`, `FacesField.tsx`, `SupportTool.tsx`, `LoadTool.tsx`, `TargetMass.tsx`, `CheckList.tsx` ; ajouter les outils au clic droit ; compléter `fr.json` et `en.json`
- [X] T029 [US1] Dessiner fixations et efforts (R10 de `research.md`) : `frontend/src/viewer/Viewer.tsx` et `partGeometry.ts` acceptent un contenu et des teintes, `frontend/src/features/study/scene/` contient symboles et flèches
- [X] T030 [US1] Contrôler sur captures d'écran, en clair et en sombre, l'étude vide, un outil ouvert, l'étude prête et l'étude bloquée ; chronométrer SC-001 et mesurer SC-005

**Checkpoint**: l'étude simple est prête ou dit pourquoi elle ne l'est pas. Arrêt pour essai.

---

## Phase 4: User Story 2 - Décrire plusieurs situations (Priority: P2)

**Goal**: plusieurs cas de charge, leur importance, un seul affiché à la fois.

**Independent Test**: contrôle 7 de `quickstart.md`.

### Tests

- [X] T031 [P] [US2] Tests Vitest : `frontend/src/lib/study/edit.test.ts` (créer, dupliquer, supprimer un cas avec ses efforts, nom vide ou déjà pris), `frontend/src/features/study/LoadCaseTool.test.tsx` (importance hors bornes, phrase qui dit ce qu'elle ne change pas), `StudyTree.test.tsx` (cas affiché, dernier cas impossible à supprimer)
- [X] T032 [P] [US2] Parcours Playwright dans `frontend/e2e/study-cases.spec.ts` : ajouter « Choc latéral », passer d'un cas à l'autre, nouvel effort dans le cas affiché, avertissement qui disparaît, cas vide nommé dans la liste, suppression annulée, tout retrouvé après un redémarrage, textes anglais

### Implémentation

- [X] T033 [US2] Compléter `frontend/src/lib/study/edit.ts` et créer `frontend/src/features/study/LoadCaseTool.tsx` ; actions des cas dans `StudyTree.tsx` et `StudyTools.tsx` ; importance selon `LoadCase.weight` et nom selon `LoadCase.name` de `data-model.md` ; dans `frontend/src/lib/study/checks.ts`, l'avertissement « un seul cas de charge » mène à la création d'un cas (SC-009)
- [X] T034 [US2] Estomper dans `frontend/src/features/study/scene/` les flèches des cas non affichés ; captures d'écran en clair et en sombre

**Checkpoint**: chaque situation a ses efforts. Arrêt pour essai.

---

## Phase 5: User Story 3 - Garder ce qui doit rester intact (Priority: P2)

**Goal**: zones conservées choisies ou d'office, visibles à leur épaisseur.

**Independent Test**: contrôles 8 et 9 de `quickstart.md`.

### Tests

- [X] T035 [P] [US3] Tests Vitest dans `frontend/src/features/study/PreservedTool.test.tsx` (épaisseur refusée, avertissement sous 2 mm, sans face), `frontend/src/lib/study/preserved.test.ts` (zones d'office et choisies, épaisseur la plus grande, tous les perçages sans doublon, zone qui survit à la fixation supprimée) et `StudyTree.test.tsx` (mention « d'office »)
- [X] T036 [P] [US3] Parcours Playwright dans `frontend/e2e/study-zones.spec.ts` : perçage fixé conservé d'office, tous les perçages en un clic, grisé sans perçage, épaisseur trop grande avec les deux masses, zone verte visible en transparence et en coupe, textes anglais

### Implémentation

- [X] T037 [US3] Créer `frontend/src/lib/study/preserved.ts` et `usePreservedMesh.ts` (zones demandées à `/api/study/preserved`), `frontend/src/features/study/PreservedTool.tsx` et « Conserver tous les perçages » dans `StudyTools.tsx` ; épaisseur selon `PreservedRegion.thickness_mm` de `data-model.md`
- [X] T038 [US3] Dessiner la matière conservée dans `frontend/src/features/study/scene/`, coupée par le plan de coupe ; captures d'écran ; mesurer SC-005 avec les 484 perçages de `plate_500`

**Checkpoint**: on voit ce qui restera. Arrêt pour essai.

---

## Phase 6: User Story 4 - Interdire un espace (Priority: P3)

**Goal**: cylindres et boîtes, à la souris et au clavier.

**Independent Test**: contrôles 10 et 11 de `quickstart.md`.

### Tests

- [X] T039 [P] [US4] Tests Vitest dans `frontend/src/lib/study/obstacles.test.ts` (position du cylindre de chaque côté, comparée à celle du moteur par `backend/tests/fixtures/obstacles.json`, dimensions de départ, côté libre, poignée convertie en valeurs) et `frontend/src/features/study/ObstacleTool.test.tsx` (valeurs refusées, retournement, phrase de FR-032, grisé sans perçage)
- [X] T040 [P] [US4] Parcours Playwright dans `frontend/e2e/study-obstacles.spec.ts`, à part pour tourner en même temps que les autres : cylindre et boîte créés, retournés, tirés à la souris puis réglés au clavier, plusieurs poignées tirées puis « OK » égalent une modification, recouvrement qui nomme les deux zones, unité corrigée après coup, textes anglais

### Implémentation

- [X] T041 [US4] Créer `frontend/src/lib/study/obstacles.ts` (R11 de `research.md`) et `frontend/src/features/study/ObstacleTool.tsx`, bornes selon `CylinderObstacle.diameter_mm`, `CylinderObstacle.length_mm`, `CylinderObstacle.offset_mm`, `BoxObstacle.center_mm` et `BoxObstacle.size_mm` de `data-model.md` ; dans `frontend/src/lib/study/checks.ts`, un message sur une zone interdite ouvre son outil (SC-009)
- [X] T042 [US4] Dessiner les zones interdites et leurs poignées (`TransformControls`) dans `frontend/src/features/study/scene/`, navigation suspendue pendant le geste ; captures d'écran ; mesurer SC-008

**Checkpoint**: le passage d'un tournevis se réserve. Arrêt pour essai.

---

## Phase 7: User Story 5 - Comparer plusieurs études (Priority: P3)

**Goal**: plusieurs études dans un projet, une seule active.

**Independent Test**: contrôle 12 de `quickstart.md`.

### Tests

- [X] T043 [P] [US5] Tests Vitest dans `frontend/src/lib/study/studies.test.ts` : créer, dupliquer (tous les identifiants changent), renommer (vide, déjà pris, majuscules), supprimer, dernière étude, annulation qui revient sur l'étude concernée, changement d'étude active hors de l'historique, outil fermé ; et 50 modifications de tous types annulées puis rétablies (SC-010)
- [X] T044 [P] [US5] Parcours Playwright dans `frontend/e2e/study-cases.spec.ts` : dupliquer, modifier la copie, revenir, supprimer, annuler, étude active retrouvée après un redémarrage, étude modifiée dans un autre onglet, textes anglais

### Implémentation

- [X] T045 [US5] Créer `frontend/src/lib/study/studies.ts` et `frontend/src/features/study/StudyNameTool.tsx` ; choix et actions des études dans `StudyList.tsx`, au-dessus de `StudyTree.tsx` ; nom selon `Study.name` de `data-model.md` ; captures d'écran

**Checkpoint**: deux idées se comparent sans perdre la première. Arrêt pour essai.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T046 Vérifier la couverture (`engine/` 85 %, `app/` 75 %), la durée des tests rapides (moins de 60 s), `ruff`, `mypy`, `eslint`, `check:api`, les tests lents et tous les parcours Edge
- [X] T047 Mettre à jour la documentation : `README.md`, `CLAUDE.md` (racine, `backend/`, `frontend/`), `docs/etude-technique.md`
- [X] T048 Rejouer `quickstart.md` en entier et y noter les mesures

---

## Dependencies & Execution Order

- **Setup → Foundational → US1** : dans cet ordre. US1 bloque toutes les autres : elle apporte les outils, le navigateur, la liste de contrôle et toutes ses règles.
- **US2, US3, US4 et US5** : indépendantes entre elles, après US1.
- **Polish** : à la fin.

Dans une user story : tests, puis moteur, puis API, puis types générés, puis interface.

### Parallel Example: User Story 1

```text
T011 à T019   tests, fichiers différents
T020, T021    géométrie et mouvements, indépendants
T025, T026    après T024
```

## Implementation Strategy

1. **MVP** : phases 1 à 3, puis arrêt pour essai. L'étude d'une équerre est complète et contrôlée.
2. **Contrôle avant dessin** : dans US1, les règles (T011 à T022) sont validées sur des études fausses avant toute interface.
3. **Ensuite** : une user story à la fois, avec un arrêt pour essai après chacune.
4. **Format figé dès les fondations** : cas, zones et études multiples sont déjà dans `project.json`. Les projets créés pendant les essais restent valables.

## Phase 9: Convergence

- [X] T049 Ne plus montrer, en attendant la réponse suivante du moteur, une ligne de contrôle dont un élément n'existe plus dans l'étude : aujourd'hui, supprimer une fixation laisse lire un instant « Effort 1 agit sur une face de  : … », dans la liste et dans l'infobulle de l'étape Calcul. Une seule règle dans `frontend/src/lib/study/useStudyReport.ts` ou `checks.ts`, pour `CheckList.tsx` et `StepTabs.tsx` ; test d'abord dans `CheckList.test.tsx` per FR-041, FR-036 (partial)
- [X] T050 Donner aux poignées d'une zone interdite les couleurs du repère X, Y, Z (jetons `--app-axis-x`, `--app-axis-y` et `--app-axis-z`, qui suivent le thème) à la place du rouge et du vert purs de `TransformControls`, proches des couleurs réservées aux zones, dans `frontend/src/features/study/scene/ObstacleHandles.tsx` ; captures d'écran en clair et en sombre per FR-044 (partial)
- [X] T051 Supprimer le texte `study.load.component` de `frontend/src/i18n/fr.json` et `en.json`, que rien n'utilise per tasks: T028 (unrequested)
