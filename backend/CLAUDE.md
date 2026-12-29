# Backend

À lire en plus du `CLAUDE.md` racine. Python 3.13, environnement `backend/.venv`.

## Couches

| Dossier | Rôle | Interdit |
|---|---|---|
| `app/api/` | Routes HTTP et SSE | Logique métier, calcul |
| `app/schemas/` | Schémas Pydantic, seule source de vérité des échanges | Dépendre de `engine/` |
| `app/services/` | Cas d'usage, lecture et écriture des projets | Calcul numérique |
| `app/jobs/` | Processus de calcul, progression, annulation | Logique propre à une feature |
| `app/core/` | Réglages, erreurs, journal | |
| `engine/` | Géométrie, calcul, optimisation : fonctions et dataclasses | FastAPI, Pydantic, `app/`, accès réseau |

## Conventions

- Tout ce qui touche à build123d ou dure plus d'une seconde passe par `app/jobs`, dans le processus de travail.
- Le moteur signale sa progression par une fonction reçue en paramètre, et consulte de la même façon une demande d'annulation.
- Erreurs : lever `AppError(code, params, status)`. Pas de phrase destinée à l'utilisateur côté Python.
- Écriture de fichier de projet : fichier temporaire, puis `os.replace`.
- Noyaux Numba : petites fonctions `@njit(cache=True)`, sans objet Python, avec un équivalent NumPy simple dans les tests.
- Nom des variables avec l'unité quand elle n'est pas évidente : `voxel_mm`, `force_n`, `stress_mpa`.

## Tests

- `tests/unit` : rapides, sans disque ni processus.
- `tests/integration` : API complète avec `httpx`, projets dans `tmp_path`.
- `tests/validation` : comparaison à des solutions connues. Ne jamais élargir une tolérance pour faire passer un test : chercher la cause.
- Marquer `@pytest.mark.slow` tout test de plus de 2 s.
- Pièces STEP de test : générées par `tests/fixtures/make_parts.py`.
