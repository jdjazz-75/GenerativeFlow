# Modèle de données : Projets et matériaux

Dates en ISO 8601, en temps universel. Noms des champs identiques dans les fichiers et dans l'API.

## ProjectFile (`project.json`)

| Champ | Type | Règle |
|---|---|---|
| `schema_version` | entier | 1 dans cette feature. Plus grand : projet « trop récent » |
| `app_version` | texte | Version de l'application qui a écrit le fichier |
| `modified_at` | date | Dernière modification du contenu. Ouvrir ne la change pas |
| `note` | texte | 2 000 caractères au plus, vide par défaut |
| `model` | `ModelSource` | |
| `study` | `Study` | |

Le nom du projet n'y est pas : c'est celui du dossier.

**ModelSource** : `file_name` (nom d'origine du STEP), `solid_index` (rang du solide choisi, ou vide), `unit` (unité corrigée, ou vide).

**Study** : `material` (`Material`, copie des valeurs). La feature 004 y ajoutera les zones, les fixations et les efforts.

## Material

| Champ | Type | Refusé | Averti hors de |
|---|---|---|---|
| `name` | texte, 60 caractères au plus | vide, ou déjà pris dans la bibliothèque | |
| `young_modulus_mpa` | nombre | ≤ 0 | 20 à 30 000 |
| `poisson_ratio` | nombre | < 0 ou ≥ 0,5 | 0,20 à 0,48 |
| `tensile_strength_mpa` | nombre | ≤ 0 | 5 à 300 |
| `layer_strength_percent` | nombre | ≤ 0 ou > 100 | 10 à 100 |
| `density_g_cm3` | nombre | ≤ 0 | 0,4 à 5 |
| `note` | texte, 500 caractères au plus | | |

Un nombre infini ou indéfini est refusé partout.

## MaterialLibrary

| Champ | Type | Règle |
|---|---|---|
| `materials` | liste de `LibraryMaterial` | PLA, PETG, puis les autres par ordre alphabétique |
| `was_reset` | booléen | Le fichier était abîmé : valeurs de départ, ancien fichier mis de côté |

**LibraryMaterial** : `material` (`Material`), `is_builtin` (PLA ou PETG : ni renommé ni supprimé), `is_modified` (fournie, et différente de ses valeurs de départ).

Fichier `materials.json` : `schema_version` et la liste des `Material`.

## ProjectList (réponse de `GET /api/projects`)

| Champ | Type | Règle |
|---|---|---|
| `folder` | texte | Emplacement des projets |
| `is_default_folder` | booléen | |
| `problem` | code d'erreur ou vide | `projects_folder_unavailable` si l'emplacement ne se lit pas, ou si un emplacement choisi a disparu |
| `projects` | liste de `ProjectSummary` | Du plus récent au plus ancien, puis par nom |

## ProjectSummary

| Champ | Type | Règle |
|---|---|---|
| `name` | texte | Nom du dossier |
| `state` | `ready`, `unreadable`, `part_missing`, `too_recent` | Seul `ready` s'ouvre |
| `has_previous` | booléen | `project.previous.json` existe : le message explique comment le reprendre. Sinon, il conseille d'importer de nouveau `model.step` |
| `modified_at` | date | Celle de `project.json`, ou celle du fichier s'il est illisible ou trop récent |
| `note` | texte | Vide si le fichier est illisible |
| `thumbnail` | texte ou vide | Change avec l'image, pour que le navigateur la relise |

## OpenProject (réponse de `GET /api/project`, vide si aucun)

| Champ | Type | Règle |
|---|---|---|
| `id` | texte | Unique par ouverture, jamais affiché |
| `name` | texte | |
| `revision` | entier | Celle du contenu seulement (R8 de `research.md`) |
| `content` | `ProjectContent` | |
| `part_id` | texte | Sa pièce, comme dans `ModelState`. Change avec l'unité |
| `needs_thumbnail` | booléen | Aucune image lisible de cette pièce : la vue 3D doit en fournir une |

**ProjectContent** : `note`, `study`. C'est ce que l'utilisateur modifie et que l'interface envoie.

## EngineEvent

Gagne `project_revision` : entier qui augmente quand le projet ouvert ou la liste des projets change.

## État dans l'interface (`projectStore`)

| Champ | Règle |
|---|---|
| `opened` | `OpenProject` du dernier échange réussi, avec le contenu affiché. Vide : aucun projet ouvert. Indéfini : le serveur n'a pas encore répondu |
| `unsaved` | Un changement n'est pas encore confirmé par le serveur |
| `saveError` | Raison du dernier échec, jusqu'à ce qu'un enregistrement réussisse ou que l'état du serveur soit repris |
| `past`, `future` | Études précédentes et annulées, 100 au plus chacune |

## Vie d'un projet

```text
             import réussi (ou solide choisi)
aucun ──────────────────────────────────────────► ouvert ◄─┐ note, étude, unité, nom
  ▲ ▲                                               │  └────┘
  │ └── ouverture échouée ou annulée                │
  │                                                 │
  └── fermeture, suppression, autre emplacement ◄───┤
                                                    └─ import ou ouverture réussis ─► un autre projet est ouvert
```

- Un import ou une ouverture en cours laisse le projet précédent ouvert jusqu'à sa réussite.
- Tout passage à un autre projet enregistre d'abord les changements en attente.

## Codes d'erreur ajoutés

| Code | Paramètres | Quand |
|---|---|---|
| `project_not_found` | `name` | Dossier absent de l'emplacement des projets |
| `project_changed` | | Projet fermé ou modifié ailleurs entre-temps |
| `project_damaged` | `name` | `project.json` illisible ou pièce absente. Une pièce présente mais illisible, ou qui n'est plus la même, donne `step_unreadable` à la fin de l'ouverture |
| `project_too_recent` | `name` | Version de fichier inconnue |
| `project_in_use` | `name` | Windows refuse : un autre programme utilise le dossier |
| `project_folder_missing` | `name` | Le dossier du projet ouvert a disparu |
| `project_not_saved` | | Écriture refusée |
| `disk_full` | | |
| `name_empty`, `name_reserved`, `name_ending`, `name_taken` | `name` | Nom refusé |
| `name_character` | `character` | |
| `name_too_long` | `limit` | |
| `projects_folder_unavailable` | `folder` | Emplacement absent, sans droit d'écriture ou qui n'est pas un dossier |
| `projects_folder_protected` | `folder` | Création bloquée par l'accès contrôlé aux dossiers de Windows (R6 de `research.md`) |
| `projects_folder_relative` | `folder` | L'emplacement saisi n'est pas un chemin complet |
| `recycle_bin_unavailable` | `name` | Corbeille absente, désactivée ou trop petite : rien n'est supprimé |
| `material_not_found` | `name` | |
| `material_name_taken` | `name` | |
| `material_builtin` | `name` | Renommer ou supprimer PLA ou PETG |
