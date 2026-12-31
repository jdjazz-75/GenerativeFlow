# Contrat : API HTTP et SSE

Complète les contrats des features [001](../../001-socle-application/contracts/api.md) et [002](../../002-import-step-visualisation/contracts/api.md) : mêmes règles de sécurité et même forme d'erreur. Schémas et codes dans [data-model.md](../data-model.md).

## Projets

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/projects` | | 200 `ProjectList` | |
| POST | `/api/projects/open` | `{ name }` | 202 `Job` | 404 `project_not_found`, 409 `job_busy`, `project_damaged` ou `project_too_recent` |
| POST | `/api/projects/rename` | `{ name, new_name }` | 204 | 404, 409 `job_busy`, `name_taken` ou `project_in_use`, 422 `name_…` |
| POST | `/api/projects/duplicate` | `{ name }` | 200 `{ name }`, celui de la copie | 404, 409 `project_damaged`, `project_too_recent`, `project_in_use`, `projects_folder_unavailable` ou `projects_folder_protected`, 507 `disk_full` |
| POST | `/api/projects/delete` | `{ name }` | 204 | 404, 409 `job_busy`, `project_in_use` ou `recycle_bin_unavailable` |
| POST | `/api/projects/show` | `{ name }`, vide pour l'emplacement lui-même, créé s'il manque | 204 | 404, 409 `projects_folder_unavailable` ou `projects_folder_protected`, 507 `disk_full` |
| PUT | `/api/projects/location` | `{ folder }`, vide pour l'emplacement par défaut | 204 | 409 `job_busy`, `projects_folder_unavailable` ou `projects_folder_protected`, 422 `projects_folder_relative` |
| GET | `/api/projects/thumbnail?name=…&version=…` | | 200 `image/png` | 404 |

## Projet ouvert

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/project` | | 200 `OpenProject` ou `null` | |
| PUT | `/api/project/content` | `{ project_id, revision, content }` | 200 `OpenProject` | 409 `project_changed`, `project_folder_missing` ou `project_not_saved`, 507 `disk_full` |
| PUT | `/api/project/thumbnail?part_id=…` | PNG, 1 Mo au plus | 204 | 409 `project_changed`, `project_folder_missing` ou `project_not_saved`, 413, 422, 507 `disk_full` |
| DELETE | `/api/project` | | 204 | 409 `job_busy` |

## Matières

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/materials` | | 200 `MaterialLibrary` | |
| PUT | `/api/materials` | `{ previous_name, material }`, `previous_name` vide pour une création | 200 `MaterialLibrary` | 404 `material_not_found`, 409 `material_name_taken` ou `material_builtin`, 422 |
| POST | `/api/materials/delete` | `{ name }` | 200 `MaterialLibrary` | 404, 409 `material_builtin` |
| POST | `/api/materials/reset` | `{ name }` | 200 `MaterialLibrary` | 404 |

## Changements des routes de la feature 002

- `POST /api/model/import` et `POST /api/model/solid` : quand le traitement réussit, un nouveau projet est créé et ouvert.
- `POST /api/model/unit` : quand le traitement réussit, l'unité est enregistrée dans le projet ouvert.
- Un traitement d'import peut donc aussi échouer avec `disk_full`, `project_folder_missing`, `project_not_saved`, `projects_folder_unavailable` ou `projects_folder_protected`. La pièce et le projet précédents restent alors en place.

## Règles

- Une ouverture est un traitement `open_project`, suivi et annulé comme tout autre. Annoncée `succeeded`, `GET /api/project` et `GET /api/model` donnent déjà le nouvel état.
- Une ouverture `failed` ou `cancelled` laisse ouvert le projet précédent.
- Fermer sans projet ouvert n'est pas une erreur.
- `DELETE /api/project` ferme seulement : rien n'est supprimé sur le disque.
- Changer l'emplacement ferme le projet ouvert et ne déplace rien. L'emplacement est essayé avant : refusé, il ne change rien. Donner celui qui est déjà utilisé ne ferme rien.
- Renommer ou supprimer le projet ouvert passe par les mêmes routes. Renommé, il garde son identifiant et sa révision. Supprimé, il est fermé.
- Renommer et supprimer peuvent aussi échouer avec `projects_folder_protected`.
- L'image d'un projet n'est acceptée que pour la pièce du projet ouvert. S'il en a déjà une, la nouvelle est ignorée sans erreur : un autre onglet a été plus rapide.
- Une image se demande avec la `version` donnée par la liste, et le navigateur la garde. Une autre version, ou une image abîmée, donne 404.

## Flux `/api/events`

`EngineEvent` gagne `project_revision`. L'interface relit `/api/project` et `/api/projects` quand ce nombre ou `instance_id` change.
