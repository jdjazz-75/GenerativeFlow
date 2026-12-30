# Implementation Plan: Import STEP et visualisation

**Branch**: `002-import-step-visualisation` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-import-step-visualisation/spec.md`

## Summary

Le navigateur envoie le fichier STEP à l'API, qui le range dans un dossier de séance et lance un traitement. Le processus de calcul lit le fichier, reconnaît les faces et les perçages, tesselle la pièce et écrit deux fichiers : un maillage binaire et une description JSON. L'interface affiche une seule géométrie fusionnée, et retrouve la face sous le curseur grâce à une table « plage de triangles vers face ».

Le socle de la feature 001 est réutilisé pour le processus de calcul, la progression, l'annulation, le flux d'événements, les panneaux et la caméra. Seul changement : le processus de calcul charge le moteur dès son lancement (R5 de `research.md`).

## Technical Context

**Language/Version**: Python 3.13 (backend), TypeScript 5.9 strict (frontend)

**Primary Dependencies**: build123d 0.15 et son noyau, NumPy ; three.js, @react-three/fiber, @react-three/drei, three-mesh-bvh ; le reste vient de la feature 001

**Storage**: dossier de séance `%LOCALAPPDATA%\GenerativeFlow\session`, vidé à chaque démarrage. L'enregistrement durable arrive avec la feature 003.

**Testing**: pytest (pièces générées par build123d), Vitest, Playwright dans Edge

**Target Platform**: Windows 11, navigateur récent (Edge, Chrome, Firefox)

**Project Type**: application web locale (backend + frontend)

**Performance Goals**: pièce de moins de 500 faces importée et affichée en moins de 5 s ; 30 images/s à 500 000 triangles ; surbrillance en moins de 100 ms

**Constraints**: hors ligne ; annulation en moins de 2 s ; un plantage du noyau CAO n'arrête pas le serveur ; rien dans la console

**Scale/Scope**: une pièce à la fois ; fichiers de 200 Mo au plus

### Dépendances ajoutées

| Paquet | Prévu par la constitution | Besoin dans cette feature |
|---|---|---|
| build123d 0.15.0 | oui | Lecture du STEP (FR-002 à FR-007) et pièces de test |
| nanocct 8.0.2.2 | noyau de build123d | Déjà installé par build123d. Déclaré parce que `engine/geometry` l'appelle directement : normales exactes, choix du mailleur, unité du fichier |
| numpy 2.6.0 | oui | Tableaux du maillage |
| three-mesh-bvh 0.8.3 | oui | Face sous le curseur (FR-019). Déjà installé par drei, même version |

build123d amène environ 35 paquets indirects et 600 Mo. `python-multipart` n'est pas ajouté : le fichier est envoyé en binaire brut.

## Constitution Check

*Contrôlé avant la recherche, puis après la conception.*

| Principe | Conformité |
|---|---|
| I. Simplicité | Aucun service en plus. La séance est un dossier : source, maillage, description. La feature 003 pourra le copier dans un projet. |
| II. Calcul juste et honnête | Volume, aires et diamètres viennent de la géométrie exacte, jamais du maillage. Une taille douteuse est signalée. Un import annulé ou échoué n'est jamais présenté comme réussi. `engine/fem` et `engine/topopt` ne sont pas touchés. |
| III. Surfaces exactes | Tolérance de tessellation de 0,05 mm. Maillage étanche, vérifié par un test. Axe, rayon et longueur des perçages conservés pour la feature 007. |
| IV. Moteur indépendant | `engine/geometry` ne connaît que build123d et NumPy. Tout passe par le processus de calcul. L'API ne fait que recevoir et servir des fichiers. |
| V. Contrat typé | Schémas Pydantic, types générés. Seul le maillage est binaire ; son format est décrit dans [contracts/mesh.md](contracts/mesh.md). |
| VI. Ergonomie | Sélection comme dans Fusion. Avertissements posés sur la vue, sans fenêtre modale. Textes en `fr` et `en`. |
| VII. Tests utiles | Pièces générées par script. Un test par user story au moins. |

Résultat : conforme, sans dérogation.

## Architecture

```text
Interface                         API                               Processus de calcul
───────────                       ───                               ───────────────────
fichier ──POST /model/import──►  session/<id>/source.step
                                  JobManager ──── import_step ────►  lecture, unité, solides
barre d'état ◄── SSE (progression) ◄───────────────────────────────  faces, perçages, maillage
                                  session/<id>/  ◄─────────────────  mesh.bin, description.json
SSE : model_revision a changé ◄── ModelStore.install()
GET /model            ◄────────── description (JSON)
GET /model/meshes/<id> ◄───────── mesh.bin
```

Points structurants, détaillés dans [research.md](research.md) :

- **Le serveur décide de la pièce en cours**, pas la page. Le traitement réussi installe la pièce juste avant d'être annoncé terminé. Recharger la page ou ouvrir un second onglet suit le même chemin.
- **`model_revision` dans le flux d'événements** : un entier qui augmente dès que la pièce ou le choix de solide change. L'interface relit `/model` quand il bouge.
- **Un seul traitement, trois usages** : premier import, choix d'un solide et correction d'unité relancent `import_step` sur le même fichier, avec d'autres paramètres. La tessellation est donc toujours faite à la bonne taille.
- **Un seul format d'affichage** : une pièce découpée en faces et un fichier découpé en solides sont tous deux un maillage et une table de plages. Le survol, le clic et la surbrillance sont écrits une fois.

## Project Structure

### Documentation (this feature)

```text
specs/002-import-step-visualisation/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md           # HTTP et SSE
│   └── mesh.md          # maillage binaire
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── engine/geometry/
│   ├── kernel.py            noyau CAO muet
│   ├── step_reader.py       fichier STEP → solides nommés, unité
│   ├── faces.py             type, aire, centre et direction de chaque face ; faces tangentes (US4)
│   ├── holes.py             regroupement des cylindres en perçages
│   ├── tessellation.py      maillage fusionné, plages, arêtes, écriture binaire
│   └── importing.py         traitement `import_step`
├── app/
│   ├── schemas/model.py     Part, Face, Hole, SolidChoice, ModelState, UnitCorrection…
│   ├── services/model_store.py   dossier de séance, pièce en cours, choix en attente
│   ├── api/model.py         routes /model
│   └── jobs/, schemas/jobs.py, api/events.py   (complétés)
└── tests/
    ├── fixtures/make_parts.py    pièces STEP générées
    ├── unit/                     test_step_reader, test_faces, test_holes, test_tessellation
    └── integration/              test_model_import
frontend/src/
├── lib/model/               useModel (lecture de /model), importStore (envoi, refus), useImportBlock, files (formats acceptés)
├── features/model/          ImportButton, DropZone, ImportNotice, UnitNotice, SolidChoicePanel, PartInfo,
│                            HoleList et SelectionInfo (US2), SectionPanel (US3),
│                            SelectionMenu et useSelectionActions (US4)
├── viewer/                  PartView, useShownPart, partGeometry, ranges, pickStore, section et SectionPlane (US3)
└── components/              Notice, Facts, Section, ContextMenu (US4)
frontend/e2e/                model.spec.ts, selection.spec.ts, section.spec.ts, parts.ts (pièces générées), bigPart.ts (500 000 triangles)
```

**Structure Decision**: structure de `CLAUDE.md`. Ce que la feature 004 réutilisera (pièce en cours, sélection, vue) va dans `lib/` et `viewer/`. Ce qui est propre à l'étape Modèle va dans `features/model/`.

## Écarts aux orientations de départ

| Orientation | Choix retenu | Raison |
|---|---|---|
| `build123d.import_step` seul | Précédé d'une lecture rapide par le noyau | `import_step` rend un résultat vide pour un fichier corrompu, sans erreur, et ne dit pas l'unité. Coût mesuré : 0,09 s pour 490 faces |
| Tessellation face par face, comme `face_mesh` | Solide maillé en une fois, puis lu face par face | Même table de faces, arêtes communes identiques, donc maillage étanche |
| Réglages du prototype | Mêmes tolérances (0,05 mm, 0,2 rad) ; autre algorithme du noyau pour les seules faces planes de plus de 50 arêtes, avec contrôle de l'aire | Plaque de 484 perçages : moins de 1 s au lieu de 6,9 s, pour le même nombre de triangles. Cet algorithme oublie parfois une face : voir R5 de `research.md` |
| Fichier en pouces généré par build123d | Écrit par le noyau | L'option `unit` de build123d convertit les coordonnées mais déclare toujours des millimètres |

## Complexity Tracking

Aucune dérogation à justifier.
