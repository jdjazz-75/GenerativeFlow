# GenerativeFlow

Application locale de generative design pour l'impression 3D FDM : STEP de Fusion en entrée, forme
optimisée en 3MF, STL ou STEP en sortie. Un seul utilisateur, Windows 11, hors ligne.

Documentation et échanges en français. Code, noms et commentaires en anglais. Interface en FR et EN.

## Où trouver quoi

| Sujet | Fichier |
|---|---|
| Règles obligatoires et pile technique figée | `.specify/memory/constitution.md` |
| Contexte commun, vocabulaire, ergonomie, couleurs | `features/000-general/features.md` |
| Besoin d'une feature, et commandes Spec Kit | `features/NNN-nom/features.md` et `speckit.md` |
| Spec, plan et tâches générés | `specs/NNN-nom/` |
| Choix techniques et mesures | `docs/etude-technique.md` |
| Règles propres à chaque côté | `backend/CLAUDE.md`, `frontend/CLAUDE.md` |

En cas de contradiction : constitution, puis spec de la feature, puis ce fichier.

## Structure

```text
backend/
  app/        API FastAPI : api/, schemas/, services/, jobs/, core/
  engine/     moteur pur : geometry/, fem/, topopt/, validation/
  tests/      unit/, integration/, validation/ (cas de référence), fixtures/
frontend/src/
  app/        disposition, étapes
  features/   un dossier par domaine (model, study, solve, result, export)
  viewer/     vue 3D
  components/ composants d'interface réutilisables
  lib/api/    client et types générés
  i18n/       fr.json, en.json
prototypes/   preuves de faisabilité, à lire mais jamais à importer
```

Sens des dépendances : `frontend → API → services → engine`. `engine/` n'importe ni FastAPI, ni Pydantic, ni `app/`.

## Commandes

Disponibles à partir de la feature 001. À tenir à jour quand elles changent.

```powershell
.\install.bat                                              # installer, ou mettre à jour après un changement
.\start.bat                                                # application complète (port 8421)
cd backend; .\.venv\Scripts\Activate.ps1                   # environnement Python
uvicorn --factory app.main:create_app --reload --port 8421 # API seule (dans backend/)
pytest -m "not slow"                                       # tests rapides
pytest tests/validation                                    # cas de référence du moteur
ruff check . ; ruff format --check . ; mypy app engine     # qualité Python
npm run dev | test | typecheck | lint | build | gen:api    # dans frontend/
npm run build ; npm run e2e                                # parcours dans Edge, sur la version construite
```

Avant de déclarer une tâche terminée : tests rapides, qualité Python et `npm run typecheck` au vert.
Si `engine/fem` ou `engine/topopt` a changé : `pytest tests/validation` en plus.

## Règles de travail

- Unités du moteur : mm, N, MPa. Convertir à la frontière de l'API.
- Grilles de voxels indexées `[z, y, x]`. Points et vecteurs en `(x, y, z)`.
- Après un changement de schéma Pydantic : `npm run gen:api` avant de toucher au frontend.
- Aucun texte visible en dur : ajouter la clé dans `fr.json` et `en.json`.
- PowerShell 5.1 : pas de `&&` ni de `||` dans les scripts et les exemples.
- Ne pas ajouter de dépendance sans la justifier dans le `plan.md`.

## Pièges déjà rencontrés

- **TypeScript** : rester en 5.9. `openapi-typescript` 7 et `typescript-eslint` 8 refusent la version 7.
- **Fixations** : ressorts raides, pas d'élimination de degrés de liberté, sinon les petits perçages disparaissent des grilles grossières.
- **Marching cubes** : passer de `[z, y, x]` à `(x, y, z)` retourne les triangles. Vérifier que le volume est positif.
- **Voxelisation** : décaler légèrement les rayons, sinon ils passent pile sur les arêtes.
- **Perçages** : un cylindre STEP peut être découpé en plusieurs faces.
- **3MF** : utiliser `lib3mf`. L'export 3MF de trimesh demande `lxml`.
- **STEP de sortie** : environ 2,5 Mo pour 1 000 facettes. Toujours simplifier avant.
- **Numba** : la première exécution compile (plusieurs secondes). Ne pas la compter dans les mesures de durée.
