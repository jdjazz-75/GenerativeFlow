# Prototypes

Preuves de faisabilité écrites avant le projet. À lire comme référence, à ne pas importer dans l'application.

| Fichier | Montre | Sert aux features |
|---|---|---|
| `solver_multigrid.py` | Calcul 3D multigrille, optimisation SIMP, vérification sur une poutre | 005, 006 |
| `step_pipeline.py` | Chaîne complète, du STEP au 3MF et au STEP allégé | 002, 005, 007 |

## Lancer

Dans un environnement Python 3.13 séparé :

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python -m pip install build123d numba scipy scikit-image trimesh manifold3d fast-simplification
.\.venv\Scripts\python solver_multigrid.py
.\.venv\Scripts\python step_pipeline.py sortie 2.0 30
```

Paramètres du second : dossier de sortie, taille de voxel en mm, nombre d'étapes. Compter environ une minute avec `2.0 30`.

## Limites connues

- Zones conservées : seulement des perçages alignés sur X, Y ou Z.
- Aucun calcul de résistance, aucune contrainte d'impression.
- Pas d'annulation, pas de suivi en direct, durées non optimisées.
