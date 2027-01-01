# Backend

À lire en plus du `CLAUDE.md` racine. Python 3.13, environnement `backend/.venv`.

## Couches

| Dossier | Rôle | Interdit |
|---|---|---|
| `app/api/` | Routes HTTP et SSE | Logique métier, calcul |
| `app/schemas/` | Schémas Pydantic, seule source de vérité des échanges | Dépendre de `engine/` |
| `app/services/` | Cas d'usage, lecture et écriture des projets | Calcul numérique |
| `app/jobs/` | Processus de calcul, progression, annulation | Logique propre à une feature |
| `app/core/` | Réglages, erreurs, journal, sécurité, écriture de fichiers | |
| `app/launcher/` | Démarrage : port, instance unique, contrôle de l'installation, fenêtre de commande | Dépendre du moteur |
| `app/tools/` | Commandes de développement | |
| `engine/` | Géométrie, calcul, optimisation : fonctions et dataclasses | FastAPI, Pydantic, `app/`, accès réseau |

## Conventions

- Tout ce qui touche à build123d ou dure plus d'une seconde passe par `app/jobs`, dans le processus de travail.
- Le moteur signale sa progression par une fonction reçue en paramètre, et consulte de la même façon une demande d'annulation.
- Nouveau traitement long : une fonction `engine/` qui reçoit un `RunContext` et appelle `ctx.checkpoint(fraction, étape)` plusieurs fois par seconde, une valeur dans `JobKind`, une ligne dans `app/jobs/registry.py`. Sans réponse à une annulation, le processus est arrêté de force après 1,5 s.
- `app/jobs/registry.py` désigne les fonctions par leur nom : le processus de l'API ne charge jamais le moteur. Le processus de calcul, lui, charge ces modules dès son démarrage, avant la première demande.
- Question sur l'étude (contrôle, matière conservée) : `services/study_checks.py`, qui a son propre processus. L'étude reste ainsi contrôlable pendant un calcul. Ce processus garde en mémoire la dernière pièce : `engine/validation/checking.py`.
- Ce que l'API doit savoir du moteur sans le charger (taille des voxels, mémoire, format d'un fichier) : un module léger à la racine de `engine/`, sans NumPy, ajouté à la liste de `test_engine_boundary.py`.
- Nouvelle règle de contrôle : une fonction dans `engine/validation/checks.py`, son code dans `BLOCKING` ou `WARNINGS` et dans `schemas/study.py`, un exemple faux dans `tests/support/studies.py`, puis ses textes côté interface. Un test refuse une règle sans exemple.
- Un traitement qui produit beaucoup de données les écrit dans un dossier et ne renvoie qu'un résumé : le résultat part chaque seconde vers toutes les pages. Exemple : `engine/geometry/importing.py`.
- Un résultat à installer dans l'application passe par `on_finish` de `JobManager.submit`, appelé juste avant que la fin du traitement soit visible. Exemple : `app/services/model_store.py`.
- Erreurs : lever `AppError(code, params, status)`, ou `EngineError(code, params)` dans le moteur. Les codes sont dans la liste fermée `ErrorCode`. Pas de phrase destinée à l'utilisateur côté Python, sauf dans `launcher/messages.py`.
- Écriture de fichier : `write_atomically` de `app/core/files.py`. Renommer ou supprimer : `when_free`, qui attend qu'un antivirus ou OneDrive lâche le fichier.
- Projet : `services/workspace.py` tient celui qui est ouvert, `services/project_folder.py` écrit sur le disque. Ne jamais appeler le gestionnaire de traitements en tenant le verrou de `Workspace` : il rappelle `Workspace` avec le sien.
- Nom reçu de l'interface : passer par `ProjectFolder.find`, qui le cherche parmi les dossiers présents. Ne jamais construire un chemin avec.
- Format de `project.json` : le changer demande une version de plus dans `project_versions.py`, sa fonction de mise à jour, et un vrai fichier de l'ancienne version dans `tests/fixtures`.
- Rien dans la console après le démarrage : un clic dans la fenêtre figerait le serveur. Utiliser le journal.
- Noyaux Numba : petites fonctions `@njit(cache=True)`, sans objet Python, avec un équivalent NumPy simple dans les tests.
- Nom des variables avec l'unité quand elle n'est pas évidente : `voxel_mm`, `force_n`, `stress_mpa`.
- Calcul de structure : `engine/fem/simulation.py` ne connaît que des triangles, des fixations et des efforts. `engine/fem/analysis.py` y mène depuis l'étude. Un calcul qui échoue a un code précis (`part_cut`, `no_convergence`, `out_of_memory`), jamais un résultat douteux.

## Tests

- Suite rapide : `python -m tests.fast`, moins de 60 s. Un nouveau fichier y est pris sans rien faire.
- `tests/unit` : rapides, sans serveur ni processus. Le moteur s'y teste par appel direct.
- `tests/integration` : API complète avec `httpx`, projets dans `tmp_path`. Les vrais Documents et la vraie corbeille ne servent que dans `Settings.from_env`, sans `GENERATIVEFLOW_DATA_DIR`.
- `tests/validation` : comparaison à des solutions connues. Ne jamais élargir une tolérance pour faire passer un test : chercher la cause. Les cas montrés dans « À propos » sont définis une seule fois, dans `engine/fem/reference.py`. Une pièce ajoutée à `make_parts.py` y est analysée d'office (`test_every_part.py`).
- Résultat d'un calcul : toujours par `Simulation.solve`, qui refuse une réponse mal équilibrée. `respond` la donne quand même, pour les seuls cas de référence : là, l'écart est la réponse.
- Marquer `@pytest.mark.slow` tout test de plus de 2 s.
- `test_launch.py` démarre la vraie application : l'interface doit être construite.
- Pièces STEP de test : générées par `tests/fixtures/make_parts.py`, disponibles par la fixture `parts`. Seule exception stockée : `noisy_countersink.step`, un défaut de Fusion impossible à reproduire.
