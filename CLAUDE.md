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
  app/        API FastAPI : api/, schemas/, services/, jobs/, core/ ; launcher/ (démarrage), tools/ (export OpenAPI)
  engine/     moteur pur : geometry/, validation/ (contrôle de l'étude), fem/ (calcul de structure) ; puis topopt/
  tests/      unit/, integration/, validation/ (cas de référence), fixtures/
frontend/src/
  app/        disposition, étapes
  features/   un dossier par domaine (system, jobs, preferences, model, projects, materials, study, solve ; puis result, export)
  viewer/     vue 3D, sélection, plan de coupe
  components/ composants d'interface réutilisables
  lib/        api/ (client et types générés), engine/ (état du moteur), model/ (pièce, sélection), project/, study/, analysis/, material/, preferences/, format/
  i18n/       fr.json, en.json
frontend/e2e/ parcours Playwright dans Edge
prototypes/   preuves de faisabilité, à lire mais jamais à importer
```

Sens des dépendances : `frontend → API → services → engine`. `engine/` n'importe ni FastAPI, ni Pydantic, ni `app/`.

## Commandes

À tenir à jour quand elles changent.

```powershell
.\install.bat                                              # installer, ou mettre à jour après un changement
.\start.bat                                                # application complète (port 8421, sinon 8422 à 8430)
cd backend; .\.venv\Scripts\Activate.ps1                   # environnement Python
uvicorn --factory app.main:create_app --reload --port 8421 # API seule (dans backend/)
python -m tests.fast                                       # tests rapides, en trois parts simultanées (dans backend/)
pytest -m slow                                             # lancement réel, plantages (interface construite) et cas de référence
pytest tests/validation                                    # cas de référence du moteur seuls
ruff check . ; ruff format --check . ; mypy app engine     # qualité Python
python tests\fixtures\make_parts.py DOSSIER                # écrire les pièces STEP d'essai (dans backend/)
npm run dev                                                # dans frontend/ : port 5173, relaie /api vers 8421
npm run test | typecheck | lint | build                    # dans frontend/
npm run gen:api | check:api                                # types de l'API : les générer, vérifier qu'ils sont à jour
npm run build ; npm run e2e                                # parcours dans Edge, sur la version construite
```

Pour ne pas toucher aux données ni à la corbeille de l'utilisateur pendant un essai : `GENERATIVEFLOW_DATA_DIR` (autre dossier) et
`GENERATIVEFLOW_NO_BROWSER=1` (pas d'onglet).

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

Développement :

- **Vitest et Playwright** : dossier courant avec `C:` en majuscule. Avec `c:`, comme dans certains terminaux, Vitest échoue sur tous les fichiers.
- **Tests de lancement et parcours e2e** : jamais pendant `npm run build`, qui vide `frontend/dist`. Jamais les deux à la fois : ils utilisent les mêmes ports.
- **Après une fusion ou un changement de branche** : les dates des fichiers changent, et `start.bat` peut demander `install.bat`. C'est normal.
- **Mesurer une durée** : le processeur est parfois bridé, et tout prend alors deux fois plus de temps. Comparer avec `main`, dans les mêmes conditions, avant d'accuser une modification.
- **Port occupé** : Windows laisse ouvrir `127.0.0.1:port` même si un autre logiciel écoute sur `0.0.0.0:port`. Passer par `app/launcher/ports.py`.
- **Remplacer un fichier** : Windows refuse tant qu'un autre programme le lit (second lancement, antivirus). Passer par `write_atomically`, qui réessaie.
- **Écrire dans les Documents** : l'accès contrôlé aux dossiers de Windows peut bloquer `python.exe`, avec « fichier introuvable » pour seule erreur. Lire le journal de Windows Defender (événement 1123), et choisir un autre emplacement dans les réglages.
- **Copier un dossier dans un parcours e2e** : `cpSync` de Node 22.17 abîme les accents (`coupé` devient `coupÃ©`). Copier fichier par fichier vers un nom accentué.
- **Couverture** : le code exécuté dans le processus de calcul n'est pas mesuré. Tester `engine/` directement. Les noyaux Numba ne le sont pas non plus une fois compilés : lancer leurs tests avec `NUMBA_DISABLE_JIT=1`.
- **TypeScript** : rester en 5.9. `openapi-typescript` 7 et `typescript-eslint` 8 refusent la version 7.
- **jsdom** : rester en 29. Les versions 30 et 31 refusent Node 22.17.

Noyau CAO (build123d, OpenCASCADE), constatés dans la feature 002 :

- **Fichier abîmé** : `import_step` ne lève aucune erreur, il rend une pièce vide. Passer par `read_step`, qui contrôle le fichier avant. Interroger un fichier mal lu fait planter le processus.
- **Lecture sans fin** : le noyau peut boucler sur un fichier qui définit deux fois le même numéro. `read_step` le refuse avant.
- **Mesures fausses** : un fichier un peu abîmé peut donner un solide fermé au volume faux, sans erreur. `importing.py` compare l'aire exacte de chaque face à celle de ses triangles, et refuse un maillage ouvert.
- **Console** : le noyau y écrit ses erreurs, et un clic dans la fenêtre le bloquerait. Appeler `silence_kernel` avant tout usage.
- **Face sans triangle** : le mailleur abandonne parfois une face sans le dire. L'algorithme Delabella le fait sur des plans, celui par défaut sur des cônes de Fusion. Passer par `tessellation.py`, qui contrôle et refait.
- **Dimensions** : les mesurer avant le maillage. Après, le noyau mesure les triangles.
- **Validité** : son contrôle refuse des pièces parfaitement utilisables. Regarder plutôt si les coques sont fermées, et si le volume n'est pas négligeable devant l'aire.
- **Durée** : créer une surface (`BRepGProp_Face`) parcourt toutes les arêtes de la face. Une fois par face, jamais une fois par arête : 20 ms au lieu de 1 s pour 490 faces.
- **Plusieurs cœurs** : le noyau prend tous les fils du PC. Appeler `limit_kernel_threads` avant un traitement parallèle.
- **Agrandir** : agrandir le solide, pas son maillage, sinon l'écart de 0,05 mm grandit aussi.

Opérations sur les solides (`manifold3d`), constatés dans la feature 004 :

- **Python bloqué** : une opération peut durer 1,7 s, pendant laquelle rien d'autre ne tourne. Toujours dans un processus de travail, jamais dans celui de l'API.
- **Épaisseur sous une face** : décaler la face entière donne un volume négatif sur un congé, et 12 % de trop sur une bille. Passer par `engine/geometry/layers.py`.
- **Solides qui se touchent** : l'écart du maillage les fait se recouvrir un peu. Réduire l'un de 0,1 mm avant de les comparer.
- **Lancer un rayon** : le garder aussi court que possible. À travers une plaque de 484 perçages, 20 000 rayons prennent 16 s ; arrêtés à la plus grande épaisseur utile, 0,5 s.

Calcul, constatés dans la feature 005 :

- **Fixations** : ressorts raides répartis sur la face. Pas d'élimination de degrés de liberté, sinon les petits perçages disparaissent des grilles grossières. Pas de ressorts aux nœuds proches : 7 % d'écart sur une barre.
- **Voxel traversé par la surface** : lui donner la raideur de la matière exacte qu'il contient. « Plein ou vide » se trompe jusqu'à 22 % sur la flèche d'une poutre, et « en proportion » jusqu'à 43 %.
- **Simple précision** : l'arrondi d'une matrice 24 × 24 crée des efforts qui n'existent pas, et une plaque souple plie alors dans le mauvais sens. Écrire la raideur sur les 18 déformations du cube (`engine/fem/element.py`).
- **Résidu** : il peut être parfait et le résultat faux. Comparer les réactions aux efforts après chaque calcul.
- **Contrainte** : ne jamais la lire sur un appui. Au bord d'un trou de 8 voxels, elle est sous-estimée de 10 %.
- **Boîte creuse à parois minces** : 84 itérations au lieu de 8, donc un calcul dix fois plus long.
- **Numba** : la première exécution compile (plusieurs secondes). Ne pas la compter dans les mesures de durée. Un noyau qui reçoit un autre type de tableau est compilé de nouveau : le déclarer dans `engine/fem/warmup.py`.

Forme finale et export, constatés dans les prototypes :

- **Marching cubes** : passer de `[z, y, x]` à `(x, y, z)` retourne les triangles. Vérifier que le volume est positif.
- **Perçages** : un cylindre STEP peut être découpé en plusieurs faces.
- **3MF** : utiliser `lib3mf`. L'export 3MF de trimesh demande `lxml`.
- **STEP de sortie** : environ 2,5 Mo pour 1 000 facettes. Toujours simplifier avant.
