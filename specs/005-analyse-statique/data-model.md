# Modèle de données : Moteur de calcul et analyse statique

Schémas Pydantic de `backend/app/schemas/`. Ce document est la référence des valeurs ; les tâches y renvoient.

## Vérification (`verification.py`)

### Verification

| Champ | Type | Sens |
|---|---|---|
| `date` | date et heure, UTC | Fin de la vérification |
| `checks` | liste de `ReferenceCheck` | Un par cas de référence, toujours dans le même ordre |
| `is_passed` | oui ou non | Tous les cas sont dans leur tolérance |
| `is_outdated` | oui ou non | Le calcul a changé depuis. Déterminé à la lecture, jamais enregistré |

### ReferenceCheck

| Champ | Type | Sens |
|---|---|---|
| `code` | `ReferenceCode` | |
| `unit` | `mm`, `MPa` ou `N` | |
| `expected` | nombre | Valeur théorique |
| `computed` | nombre ou vide | Valeur calculée. Vide si le calcul de ce cas n'aboutit pas, ou s'il est mal équilibré (FR-006) : le cas a alors échoué. Seul `reactions` garde sa valeur dans le second cas, car l'écart est ce qu'il mesure |
| `error_percent` | nombre ou vide | Écart relatif, avec son signe. Vide en même temps que `computed` |
| `tolerance_percent` | nombre | |
| `is_passed` | oui ou non | |

`ReferenceCode`, liste fermée, avec les tolérances de [R11](research.md) : `beam_deflection`, `beam_stress`, `bar_elongation`, `hole_stress`, `reactions`. Ce dernier donne le plus grand écart rencontré sur les autres cas, en force et en moment comme dans [R7](research.md) : il peut donc être hors tolérance alors que la réaction a la bonne longueur. Il est vide si l'un d'eux n'aboutit pas.

### Fichiers des données de l'application

| Fichier | Contenu |
|---|---|
| `verification.json` | La dernière vérification terminée, et la version du calcul : empreinte de `engine/` et de `requirements.lock` |
| `speed.json` | `seconds_per_cell_iteration`, `iterations`, `cells` et `date` du dernier calcul d'au moins 20 000 voxels |
| `numba-cache/` | Noyaux compilés. Peut être effacé à tout moment |

Un fichier absent ou illisible vaut « jamais fait ».

## Qualité (`analysis.py`)

| `Quality` | Voxels visés |
|---|---|
| `preview` | 25 000 |
| `standard` (par défaut) | 100 000 |
| `fine` | 250 000 |
| `very_fine` | 1 000 000 |

`ProjectContent.quality` garde le choix. Un projet sans ce champ vaut `standard` : `schema_version` reste à 2. Ce n'est pas une modification de l'étude, et Ctrl + Z ne la concerne pas.

### QualityInfo (user story 5)

| Champ | Type | Sens |
|---|---|---|
| `quality` | `Quality` | |
| `cell_size_mm` | nombre | `(volume / voxels visés)^(1/3)` |
| `memory_gb` | nombre | Estimation, d'après la boîte de la pièce |
| `is_affordable` | oui ou non | L'estimation tient dans la mémoire libre du PC. Sans importance pendant un calcul : l'interface l'ignore alors |

## Analyse (`analysis.py`)

### Analysis

| Champ | Type | Sens |
|---|---|---|
| `id` | identifiant | Tiré au sort par le serveur. C'est le nom du dossier |
| `date` | date et heure, UTC | |
| `study` | `Study` | Telle qu'elle était au lancement. `study.id` dit à quelle étude l'analyse appartient |
| `quality`, `cell_size_mm`, `cell_count` | | `cell_count` : voxels qui contiennent de la matière |
| `cases` | liste de `CaseResult` | Dans l'ordre des cas de l'étude |

### CaseResult

| Champ | Type | Sens |
|---|---|---|
| `case_id` | identifiant | |
| `max_displacement_mm` | nombre | Sur toute la surface |
| `max_stress_mpa` | nombre | Von Mises, hors de la zone peu fiable |
| `max_stress_at` | trois nombres | Repère du fichier STEP |
| `is_stress_reliable` | oui ou non | Non si toute la pièce est dans la zone peu fiable : le maximum est alors celui de toute la surface |
| `discarded_peak_mpa` | nombre ou vide | Le pic écarté, s'il dépasse `max_stress_mpa` |
| `max_tension_mpa` | nombre | 0 ou plus, hors de la zone peu fiable |
| `max_compression_mpa` | nombre | 0 ou moins, hors de la zone peu fiable |
| `imbalance_percent` | nombre | Écart entre réactions et efforts, 0,1 au plus |

### Sur le disque

```text
<projet>/analyses/<Analysis.id>/
├── analysis.json     Analysis
└── surface.bin       voir contracts/surface.md
```

- Une étude a au plus une analyse : la nouvelle est écrite en entier, puis l'ancienne est effacée.
- Le moteur écrit directement dans ce dossier, et `analysis.json` vient en dernier. Un dossier sans ce fichier est un calcul interrompu : il est retiré à l'ouverture du projet.
- Le nom du dossier vient du serveur, jamais d'une valeur reçue. Un dossier illisible est ignoré.
- L'analyse d'une étude supprimée est gardée jusqu'à la prochaine ouverture du projet, pour que l'annulation la retrouve.
- Changer de pièce ou corriger son unité retire toutes les analyses du projet.

### Périmée

Une analyse est **à jour** si, dans `Analysis.study` et dans l'étude en cours, ceci est identique. Le reste ne compte pas.

| Élément | Comparé |
|---|---|
| `material` | Module de Young et coefficient de Poisson |
| `supports` | Faces et sorte, sans tenir compte de l'ordre |
| `load_cases` | Identifiant, puis faces, force et direction de chaque effort |

La qualité ne la périme pas : elle est affichée avec les résultats.

## Parois (`study.py`, user story 5)

| Champ | Type | Sens |
|---|---|---|
| `WallReport.thinnest_mm` | nombre ou vide | La paroi la plus mince trouvée. Vide si toutes dépassent 2 voxels de la qualité Aperçu, ou si la pièce n'est pas fermée |
| `WallReport.place` | trois nombres ou vide | Un point d'un de ses côtés, dans le repère du fichier STEP |
| `WallReport.outwards` | trois nombres ou vide | Direction de l'extérieur à cet endroit, de longueur 1 |

Trop mince : moins de 2 × `cell_size_mm`. L'épaisseur des zones conservées est dans l'étude, y compris celles des fixations et des efforts.

## Travaux (`jobs.py`)

| `JobKind` ajouté | Cible |
|---|---|
| `verify` | `engine.fem.reference:verify` |
| `analyse` | `engine.fem.analysis:analyse` |
| `measure_walls` | `engine.validation.checking:measure_walls` (user story 5). Dans le processus des contrôles de l'étude, pour répondre pendant un calcul |

| `JobStage` ajouté | Moment |
|---|---|
| `preparing` | Compilation des noyaux, voxels, grilles |
| `solving` | Résolution |
| `evaluating` | Lecture des résultats à la surface |

`EngineEvent.analysis_revision` augmente quand la liste des analyses change.

## Codes d'erreur ajoutés

| Code | Paramètres | Message : cause et remède |
|---|---|---|
| `part_open` | | La surface de la pièce n'est pas fermée. L'exporter de nouveau depuis Fusion |
| `part_cut` | | Une partie de la pièce n'est reliée à aucune fixation. Choisir une qualité plus fine |
| `no_convergence` | | Le calcul n'aboutit pas. Vérifier les fixations, ou choisir une qualité plus fine |
| `out_of_memory` | | Mémoire insuffisante. Choisir une qualité plus grossière, ou fermer d'autres logiciels |
| `verification_failed` | `case` | La vérification a échoué sur ce cas de référence, hors tolérance ou sans résultat. Ne pas se fier aux calculs ; effacer `backend\.venv`, relancer `install.bat`, puis refaire la vérification |
| `study_not_ready` | | L'étude a encore une erreur bloquante |
| `analysis_not_found` | | L'analyse n'existe plus |

## Moteur (`engine/`, dataclasses)

| Type | Contenu |
|---|---|
| `Material` | E (MPa), ν |
| `Grid` | origine (mm), taille de voxel (mm), dimensions `[z, y, x]` |
| `Matter` | part de matière de chaque voxel ; place et 27 moments des voxels coupés |
| `Hold` | triangles d'une fixation, et si elle est glissante |
| `Push` | triangles d'un effort, et sa force (vecteur, N) |
| `Simulation` | une pièce, sa grille et ses fixations, prêtes à recevoir des efforts |
| `Response` | déplacement aux nœuds, itérations, durée, équilibre ; donne déplacement et contrainte en tout point de la surface |
| `Balance` | réaction, écart relatif en force et en moment |

## Cycle de vie d'une analyse

```text
         lancer                      réussi et équilibré
aucune ─────────► travail en cours ─────────────────────► à jour ◄──► périmée   (selon l'étude en cours)
   ▲                    │                                    │
   └── annulé, échec ───┘ (l'analyse précédente reste)       └── pièce changée, nouvelle analyse ──► retirée
```

Pendant un travail, le serveur refuse d'ouvrir, de fermer ou de remplacer un projet (`job_busy`). L'interface demande confirmation, annule le travail, attend sa fin, puis continue.
