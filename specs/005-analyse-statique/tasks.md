# Tasks: Moteur de calcul et analyse statique

**Input**: documents de `/specs/005-analyse-statique/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/api.md](contracts/api.md), [contracts/surface.md](contracts/surface.md)

**Tests**: demandés pour chaque user story, écrits avant le code qu'ils vérifient.

**Format** : `[ID] [P?] [Story] Description`. `[P]` = réalisable en parallèle (fichiers différents, aucune dépendance en attente).

## Phase 1: Setup

**Purpose**: dépendances installées et figées.

- [X] T001 Ajouter `numba` 0.68.1 et `scipy` 1.18.1 à `backend/pyproject.toml`, y passer `numpy` à 2.5.5, l'installer dans `backend/.venv`, mettre `backend/requirements.lock` à jour (avec `llvmlite` 0.50.0) sans changer les autres versions, et rejouer toute la suite existante, tests lents compris (R10 de `research.md`)

---

## Phase 2: Foundational

**Purpose**: description de la matière d'une pièce en voxels, et processus de calcul prêt pour Numba. Bloque toutes les user stories.

### Tests

- [X] T002 [P] Tests dans `backend/tests/unit/test_voxels.py` : taille de voxel et dimensions multiples de 16, pièce centrée, volume total exact (bloc, bloc tourné, équerre percée, bille), moments d'un voxel coupé comparés à un calcul à la main et à un tirage de points, paroi dans le plan de la grille, pièce tournée d'un quart de tour, groupe isolé de voxels retiré ou signalé selon sa taille (R1, R7 et R8 de `research.md`)
- [X] T003 [P] Tests dans `backend/tests/unit/test_sampling.py` : aire totale et centre conservés, côtés sous la longueur demandée, deux triangles voisins toujours jointifs après découpe, normales
- [X] T004 [P] Tests dans `backend/tests/integration/test_worker_warmup.py` : le processus est prêt avant la fin de la préparation, un travail envoyé pendant la préparation passe entre deux étapes, une étape qui échoue est notée au journal sans rien arrêter, le cache est écrit dans le dossier de données de l'essai et nulle part ailleurs

### Implémentation

- [X] T005 [P] Créer `backend/engine/geometry/voxels.py` : `Grid`, `Matter`, grille d'une pièce, part exacte et moments de chaque voxel, groupes reliés (R1, R7 et R8 de `research.md`)
- [X] T006 [P] Créer `backend/engine/geometry/sampling.py` : points, aires et normales répartis sur des triangles, découpe jointive
- [X] T007 Compléter `backend/app/jobs/worker.py`, `registry.py` et `manager.py` : dossier du cache de Numba donné avant tout import du moteur, étapes de préparation faites une par une quand rien n'attend (R9 de `research.md`) ; étendre `backend/tests/unit/test_engine_boundary.py` à Numba et SciPy

**Checkpoint**: l'application marche comme avant, et la matière de toute pièce est connue voxel par voxel.

---

## Phase 3: User Story 1 - Savoir si le calcul est juste (Priority: P1) 🎯 MVP

**Goal**: moteur validé sur les cas de référence, et vérification dans « À propos ».

**Independent Test**: `pytest tests/validation`, puis contrôles 1 à 4 de `quickstart.md`.

### Tests du moteur

- [X] T008 [P] [US1] Créer `backend/tests/validation/test_reference.py` : chaque cas de la liste de `engine/fem/reference.py` est dans sa tolérance (SC-001 à SC-004), et les écarts s'affichent avec `-v` ; en `slow`, les mêmes cas à trois finesses et sous trois orientations, avec FR-003 dès 4 voxels d'épaisseur et la plaque percée dès 12 voxels sur le diamètre
- [X] T009 [P] [US1] Créer `backend/tests/validation/test_cross_checks.py` : petit bloc coupé comparé à un assemblage complet résolu par SciPy ; pièce tournée d'un quart de tour ; effort doublé (SC-005) ; deux efforts ensemble égalent leur somme ; plaque mince et souple à quatre finesses (R3 de `research.md`) ; appui glissant ; pièce serrée dont la résultante est nulle ; face d'un effort et perçage fixé plus petits qu'un voxel
- [X] T010 [P] [US1] Créer `backend/tests/validation/test_failures.py` : pièce coupée, arrêt avant convergence, équilibre faussé à dessein et matériau absurde finissent tous en échec, avec le code de `data-model.md` et sans aucune valeur (SC-009)
- [X] T011 [P] [US1] Tests dans `backend/tests/unit/test_element.py` et `test_kernels.py` : symétrie, six mouvements sans énergie, étirement uniforme exact, voxel coupé à moitié comparé à l'intégrale, même voxel plein par les deux voies, chaque noyau comparé à un équivalent NumPy simple, restriction transposée de la prolongation, résultat identique avec un seul fil
- [X] T012 [P] [US1] Tests dans `backend/tests/unit/test_multigrid.py` et `test_stress.py` : nombre d'itérations borné sur l'équerre tenue par ses perçages et sur une plaque mince, niveau grossier exact, nœuds vides à zéro, annulation entre deux itérations ; champ linéaire retrouvé exactement à la surface, von Mises et contrainte principale signée comparées à des cas simples (traction, compression, cisaillement)

### Implémentation : moteur

- [X] T013 [P] [US1] Créer `backend/engine/material.py` et `backend/engine/fem/element.py` : cube avec modes internes, blocs du produit rapide, voxel coupé sur ses 18 déformations (R1 à R3 de `research.md`)
- [X] T014 [US1] Créer `backend/engine/fem/kernels.py` et `cells.py` : produits des trois sortes de voxels, passages entre niveaux, lissage, opérations sur les vecteurs, ressorts et efforts répartis, blocs de lissage (R3 à R5 de `research.md`)
- [X] T015 [US1] Créer `backend/engine/fem/multigrid.py` et `solver.py` : niveaux, cycle, niveau grossier, gradient conjugué, arrêt, échec (R4 de `research.md`)
- [X] T016 [US1] Créer `backend/engine/fem/stress.py` et `simulation.py` : la chaîne complète, équilibre relu en force et en moment, trois champs à la surface (R6 et R7 de `research.md`)
- [X] T017 [US1] Créer `backend/engine/fem/reference.py` : cas de R11 de `research.md` et point d'entrée `verify`, avec progression et vitesse mesurée ; créer `warmup.py` et l'inscrire dans `backend/app/jobs/registry.py`
- [X] T018 [US1] Mesurer la durée, les itérations et la mémoire à 100 000 et à 1 million de voxels (équerre et grande plaque), et la durée de la vérification complète (SC-012), corriger ce qui dépasse les limites de la constitution, et noter le tout dans `quickstart.md`

**Checkpoint**: tous les tests de `tests/validation` passent. Aucune interface avant ce point.

### Tests de la vérification dans l'application

- [X] T019 [P] [US1] Tests dans `backend/tests/integration/test_verification.py`, avec le vrai processus : jamais faite, faite, relue après un redémarrage, caduque quand l'empreinte change, hors tolérance (enregistrée, travail en échec avec `verification_failed` et le cas), annulée en moins de 2 s (SC-008, la précédente reste), fichier illisible, sans projet ouvert, API sous 200 ms pendant la vérification, `speed.json` écrit
- [X] T020 [P] [US1] Tests Vitest dans `frontend/src/features/system/Verification.test.tsx` : jamais faite, réussie, caduque, hors tolérance avec le cas nommé, en cours, grisée pendant un autre travail, nombres et unités dans les deux langues
- [X] T021 [P] [US1] Parcours Playwright dans `frontend/e2e/verification.spec.ts` : lancer sans projet, progression, annuler, relancer jusqu'au tableau, fermer et rouvrir l'onglet pendant le calcul, résultat retrouvé après un redémarrage, textes anglais

### Implémentation : application

- [X] T022 [US1] Créer `backend/app/schemas/verification.py` selon `Verification` et `ReferenceCheck` de `data-model.md` (dont `Verification.is_outdated`, `Verification.is_passed`, `ReferenceCheck.code`, `ReferenceCheck.unit`, `ReferenceCheck.error_percent` et `ReferenceCheck.tolerance_percent` de `data-model.md`), `backend/app/services/verifications.py` et `backend/app/api/verification.py` selon `contracts/api.md` ; ajouter travaux, étapes et codes d'erreur ; régénérer les types
- [X] T023 [US1] Créer `frontend/src/features/system/Verification.tsx` et le placer dans `AboutPanel.tsx` ; ajouter le client, la lecture après un travail terminé et les textes dans `fr.json` et `en.json` ; captures d'écran en clair et en sombre

**Checkpoint**: l'utilisateur lit les écarts sur son PC. Arrêt pour essai.

---

## Phase 4: User Story 2 - Voir comment la pièce se déforme et où elle travaille (Priority: P2)

**Goal**: analyser la pièce de l'étude, voir trois cartes et leurs maximums, retrouver l'analyse.

**Independent Test**: contrôles 5 à 13 de `quickstart.md`.

### Tests

- [X] T024 [P] [US2] Tests dans `backend/tests/validation/test_analysis.py` : équerre de bout en bout (sens de la flèche, maximums hors de la bande de 2 voxels, pic écarté, toute la pièce dans la bande, plusieurs cas égaux à leurs calculs séparés, étude non prête refusée), et SC-006 en `slow`
- [X] T025 [P] [US2] Tests dans `backend/tests/unit/test_surface_file.py` : écrit puis relu à l'identique, fichier coupé refusé, surface fermée, déplacement égal aux points de même position ; écrire le fichier d'essai partagé `backend/tests/fixtures/surface.bin` selon `contracts/surface.md`
- [X] T026 [P] [US2] Tests dans `backend/tests/integration/test_analyses.py`, avec le vrai processus : lancer, lister, lire la surface, remplacer, annuler (la précédente reste), processus tué, étude supprimée puis rendue, pièce remplacée, unité corrigée, projet dupliqué, rouvert, enregistré ailleurs, dossier abîmé, projet de la feature 004, mémoire insuffisante, disque plein
- [X] T027 [P] [US2] Tests Vitest dans `frontend/src/lib/analysis/` : lecture du fichier d'essai partagé, échelle et graduations (valeurs égales, nulles, centrée sur zéro, au-delà de l'échelle), trois chiffres significatifs, analyse à jour ou périmée pour chaque champ de l'étude (FR-034, FR-035)
- [X] T028 [P] [US2] Tests Vitest dans `frontend/src/features/solve/` : lancement grisé avec sa raison, résultats d'un cas, pic « peu fiable », grand déplacement, périmée, échec avec sa cause, confirmation avant de perdre un calcul
- [X] T029 [P] [US2] Parcours Playwright dans `frontend/e2e/solve.spec.ts` : équerre analysée de bout en bout, étude modifiée pendant le calcul (FR-014), champs et cas, modifier puis annuler, plan de coupe, fermer le projet pendant un calcul, tout retrouvé après un redémarrage, étapes Modèle et Étude inchangées, textes anglais

### Implémentation : moteur et API

- [X] T030 [US2] Créer `backend/engine/fem/surface_file.py` et `analysis.py` : contrôle de l'étude, fixations et efforts d'une vraie pièce, surface redécoupée, zone peu fiable, un cas après l'autre (R13 de `research.md`)
- [X] T031 [US2] Créer `backend/app/schemas/analysis.py` selon `Analysis` et `CaseResult` de `data-model.md` (dont `Analysis.id`, `Analysis.study`, `CaseResult.max_displacement_mm`, `CaseResult.max_stress_mpa`, `CaseResult.max_stress_at`, `CaseResult.is_stress_reliable`, `CaseResult.discarded_peak_mpa`, `CaseResult.max_tension_mpa`, `CaseResult.max_compression_mpa` et `CaseResult.imbalance_percent` de `data-model.md`), et `ProjectContent.quality` selon la table `Quality` de `data-model.md`
- [X] T032 [US2] Créer `backend/app/services/analyses.py` et `backend/app/api/analyses.py` selon `contracts/api.md` ; brancher `workspace.py`, `model_store.py` et `project_folder.py` (pièce changée, copie, ouverture) ; `EngineEvent.analysis_revision` de `data-model.md` ; régénérer les types

### Implémentation : interface

- [X] T033 [P] [US2] Créer `frontend/src/lib/analysis/` : lecture du fichier, champs, échelles, comparaison avec l'étude (R14 de `research.md`), état affiché
- [X] T034 [P] [US2] Ajouter à `frontend/src/viewer/` la pièce colorée par valeur et les deux échelles de couleurs, contrôlées pour les daltoniens, en clair et en sombre
- [X] T035 [US2] Ouvrir l'étape Calcul : `frontend/src/app/steps.ts`, `Ribbon.tsx`, `BrowserPanel.tsx`, `PropertiesPanel.tsx` et `Workspace.tsx` ; créer `frontend/src/features/solve/` (lancement, résultats, cas, champ, légende, marque du maximum) ; confirmation avant de perdre un calcul ; textes dans `fr.json` et `en.json`
- [X] T036 [US2] Contrôler sur captures d'écran les trois cartes, la légende, l'analyse périmée et l'échec, en clair et en sombre ; mesurer SC-006, SC-007 et SC-010

**Checkpoint**: la pièce pleine se lit en couleurs. Arrêt pour essai.

---

## Phase 5: User Story 3 - Lire la valeur à un endroit précis (Priority: P3)

**Goal**: une sonde qui donne les trois champs.

**Independent Test**: contrôle 14 de `quickstart.md`.

- [X] T037 [P] [US3] Tests Vitest dans `frontend/src/lib/analysis/probe.test.ts` (valeurs interpolées dans un triangle, bord peu fiable, point du côté masqué par la coupe) et `frontend/src/features/solve/ProbeLabel.test.tsx` (sens en toutes lettres, changement de cas, Échap) ; compléter `frontend/e2e/solve.spec.ts`
- [X] T038 [US3] Créer `frontend/src/lib/analysis/probe.ts` et `frontend/src/features/solve/ProbeLabel.tsx`, bouton de la sonde dans le ruban ; captures d'écran

**Checkpoint**: tout point de la pièce se lit. Arrêt pour essai.

---

## Phase 6: User Story 4 - Voir le mouvement de la pièce (Priority: P3)

**Goal**: déformée amplifiée, réglable et animée.

**Independent Test**: contrôle 15 de `quickstart.md`.

- [X] T039 [P] [US4] Tests Vitest dans `frontend/src/lib/analysis/deformation.test.ts` (facteur de départ lisible pour une pièce raide, souple ou immobile, bornes) et `frontend/src/features/solve/DeformationField.test.tsx` (facteur écrit, animation arrêtée par défaut et au changement d'étape) ; compléter `frontend/e2e/solve.spec.ts`
- [X] T040 [US4] Créer `frontend/src/lib/analysis/deformation.ts` et `frontend/src/features/solve/DeformationField.tsx` ; déformer pièce, arêtes, coupe, marque du maximum et sonde ensemble dans `frontend/src/viewer/` ; captures d'écran ; mesurer 30 images/s pendant l'animation

**Checkpoint**: on voit la pièce plier. Arrêt pour essai.

---

## Phase 7: User Story 5 - Savoir si le calcul est assez fin (Priority: P3)

**Goal**: qualité au choix, avertissement de paroi mince.

**Independent Test**: contrôle 16 de `quickstart.md`.

- [X] T041 [P] [US5] Tests dans `backend/tests/unit/test_walls.py` : plaque, nervure, tube, paroi inclinée, bloc sans paroi, arête vive qui n'est pas une paroi, pièce non fermée ; tests dans `backend/tests/integration/test_analyses.py` : qualités, mémoire estimée, `/study/walls`
- [X] T042 [P] [US5] Tests Vitest dans `frontend/src/features/solve/QualityField.test.tsx` : taille de voxel, paroi et zone conservée trop minces, qualité proposée en un clic, aucune ne suffit, qualité grisée faute de mémoire ; compléter `frontend/e2e/solve.spec.ts`
- [X] T043 [US5] Créer `backend/engine/validation/walls.py` (R15 de `research.md`) et sa route ; celle de `/api/analyses/qualities` ; `WallReport.thinnest_mm`, `WallReport.place` et `WallReport.outwards`, `QualityInfo.cell_size_mm`, `QualityInfo.memory_gb` et `QualityInfo.is_affordable` de `data-model.md` ; régénérer les types
- [X] T044 [US5] Créer `frontend/src/features/solve/QualityField.tsx` et l'avertissement ; captures d'écran

**Checkpoint**: une paroi trop mince se voit avant le calcul. Arrêt pour essai.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T045 Vérifier la couverture (`engine/` 85 %, `app/` 75 %), la durée des tests rapides (moins de 60 s), `ruff`, `mypy`, `eslint`, `check:api`, les tests de référence, les tests lents et tous les parcours Edge
- [X] T046 Mettre à jour la documentation : `README.md`, `CLAUDE.md` (racine, `backend/`, `frontend/`), `docs/etude-technique.md`
- [X] T047 Rejouer `quickstart.md` en entier et y noter les mesures

---

## Dependencies & Execution Order

- **Setup → Foundational → US1 → US2** : dans cet ordre. US2 utilise le moteur validé par US1.
- **US3, US4 et US5** : indépendantes entre elles, après US2.
- **Polish** : à la fin.

Dans US1, T008 à T018 se terminent avant T019 : aucune interface tant qu'un test de référence échoue. Ensuite, dans chaque user story : tests, puis moteur, puis API, puis types générés, puis interface.

### Parallel Example: User Story 1

```text
T008 à T012   tests du moteur, fichiers différents
T013          avant T014, puis T015 et T016
T019 à T021   tests de l'application, après T018
```

## Implementation Strategy

1. **MVP** : phases 1 à 3, puis arrêt pour essai. Le calcul est prouvé, et l'utilisateur lit les écarts sur son PC.
2. **Cas de référence d'abord** : ils échouent, puis le moteur les fait passer un par un. Aucune tolérance n'est élargie.
3. **Ensuite** : une user story à la fois, avec un arrêt pour essai après chacune.
4. **Une seule chaîne** : US2 ajoute une entrée à `simulation.py`, pas un second calcul.

## Phase 9: Convergence

- [X] T048 CRITICAL Justifier dans « Complexity Tracking » de `specs/005-analyse-statique/plan.md` qu'une tige de 200 mm inclinée demande 6,0 Go à 1 million de voxels, au-delà des 4 Go de la constitution (mesure dans R8 de `research.md`) : pourquoi la boîte coûte autant que la matière, ce qui protège l'utilisateur (mémoire estimée avant le lancement, qualité grisée si elle manque), et l'alternative plus simple écartée ; corriger « conforme, sans dérogation » au-dessus per Constitution: Gouvernance et contraintes de performance (contradicts)
- [X] T049 Faire d'un cas de référence qui ne se résout pas, ou dont les réactions n'équilibrent pas les efforts, un échec de vérification qui nomme ce cas et qui est enregistré : aujourd'hui `verify` de `backend/engine/fem/reference.py` s'arrête sur `no_convergence`, sans cas, avec un conseil qui parle de fixations et de qualité, et « À propos » garde le résultat précédent. Toucher aussi `backend/app/services/verifications.py`, le schéma et `frontend/src/features/system/Verification.tsx` si une valeur calculée peut manquer. Tests d'abord : moteur dans `backend/tests/unit/`, puis `test_verification.py`, puis le panneau, dans les deux langues per US1/AC9, FR-008, FR-010 (partial)
- [X] T050 Vérifier par un test que les réactions égalent les efforts à 0,1 % près sur toutes les pièces saines de `backend/tests/fixtures/make_parts.py`, avec deux cas de charge de directions différentes, dans `backend/tests/validation/` ; une pièce ajoutée plus tard doit y entrer d'elle-même, et celles que la liste de contrôle refuse (`thin_sheet`, `tiny`) y être nommées avec cette raison per SC-004 (partial)
- [X] T051 Afficher avec trois chiffres significatifs, comme partout ailleurs, la valeur attendue et la valeur calculée de chaque cas dans `frontend/src/features/system/Verification.tsx` : l'écart en pourcentage dit déjà ce que le quatrième chiffre montrait ; test du panneau d'abord per FR-036 (contradicts)
- [X] T052 Ajouter le traitement `measure_walls` et sa cible à la liste « `JobKind` ajouté » de `specs/005-analyse-statique/data-model.md` per plan: modèle de données, FR-031 (partial)

## Phase 10: Convergence

- [X] T053 CRITICAL Dire quoi faire quand la vérification du calcul échoue, dans `verification_failed` et `verification.verdicts.failed` de `frontend/src/i18n/fr.json` et `en.json` : aujourd'hui, ils nomment le cas et disent de ne pas se fier au calcul, sans remède. Proposer d'effacer `backend\.venv` puis de relancer `install.bat`, qui remet alors les composants du calcul dans leur version prévue (seul, il saute ce qu'il a déjà installé), et de refaire la vérification ; compléter la ligne `verification_failed` de `data-model.md`. Tests d'abord dans `Verification.test.tsx` et `JobProgress.test.tsx` per Constitution VI, FR-008 (partial)
- [X] T054 Ne donner aucune valeur d'un cas de référence mal équilibré, sauf l'écart d'équilibre lui-même : aujourd'hui, `_Specimen.trial` de `backend/engine/fem/reference.py` lit quand même sa flèche, son allongement ou sa contrainte, qui peuvent s'afficher dans leur tolérance. Les mettre en échec, sans valeur ; `ReferenceCheck.computed` de `data-model.md` le précise. Test d'abord : `test_forces_out_of_balance_are_a_failed_case` de `backend/tests/unit/test_reference.py`, qui demande aujourd'hui le contraire per FR-006, Constitution II (contradicts)
