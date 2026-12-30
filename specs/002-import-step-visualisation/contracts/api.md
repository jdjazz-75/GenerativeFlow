# Contrat : API HTTP et SSE

Complète le contrat de la [feature 001](../../001-socle-application/contracts/api.md) : mêmes règles de sécurité et même forme d'erreur. Schémas dans [data-model.md](../data-model.md).

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/model` | | 200 `ModelState` | |
| POST | `/api/model/import?file_name=…` | contenu du fichier, `application/octet-stream` | 202 `Job` | 409 `job_busy`, 413 `file_too_large`, 415 `unsupported_format` ou `mesh_format` |
| POST | `/api/model/solid` | `{ choice_id, index }` | 202 `Job` | 409 `job_busy` ou `model_changed`, 422 `invalid_request` |
| DELETE | `/api/model/choice` | | 204 | |
| POST | `/api/model/unit` | `{ part_id, unit }` | 202 `Job` | 409 `job_busy` ou `model_changed`, 422 `invalid_request` si l'unité du fichier est inconnue |
| GET | `/api/model/meshes/{id}` | | 200 binaire, voir [mesh.md](mesh.md) | 404 `model_changed` |

Règles :

- Les trois demandes en 202 lancent un traitement `import_step`, suivi et annulé comme tout autre (`/api/events`, `/api/jobs/{id}/cancel`).
- Quand un traitement `import_step` est annoncé `succeeded`, `GET /api/model` donne déjà le nouvel état.
- Un traitement `failed` ou `cancelled` laisse `GET /api/model` inchangé.
- Erreurs du traitement lui-même, dans `Job.error` : `step_unreadable`, `no_closed_solid`, `worker_crashed`, `job_failed`.
- Un fichier refusé (format, taille, traitement en cours) est reçu jusqu'au bout sans être gardé, puis la réponse part : le navigateur peut ainsi la lire.
- Renoncer à un choix déjà disparu n'est pas une erreur.
- Un maillage ne change jamais pour un identifiant donné : il est mis en cache sans limite.

## Flux `/api/events`

`EngineEvent` gagne `model_revision`. L'interface relit `/api/model` quand ce nombre ou `instance_id` change.
