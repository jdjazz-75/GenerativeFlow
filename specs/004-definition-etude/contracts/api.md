# Contrat : API HTTP

Complète les contrats des features [002](../../002-import-step-visualisation/contracts/api.md) et [003](../../003-projets-materiaux/contracts/api.md) : mêmes règles de sécurité et même forme d'erreur. Schémas et codes dans [data-model.md](../data-model.md).

## Étude

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| POST | `/api/study/check` | `{ part_id, study }` | 200 `StudyReport` | 409 `model_changed`, 422 `invalid_request`, 500 `job_failed` ou `worker_crashed` |
| POST | `/api/study/preserved` | `{ part_id, regions: [{ faces, thickness_mm }] }` | 200 `application/octet-stream` | les mêmes |

- Ces routes n'enregistrent rien et ne changent rien : elles jugent l'étude reçue, qui peut ne pas être enregistrée.
- `part_id` est celui de la pièce ouverte. Une autre donne `model_changed` : l'interface attend la nouvelle pièce, puis redemande.
- Une étude incomplète ou absurde n'est pas une erreur HTTP : c'est un `StudyReport` avec des contrôles bloquants.
- `/preserved` répond par un maillage au format [GFM1](../../002-import-step-visualisation/contracts/mesh.md), sans arêtes, dans le même repère que celui de la pièce. Il est vide s'il n'y a rien à montrer. Une face que la pièce n'a pas est ignorée.
- Les demandes sont traitées une par une, dans un processus à part, pendant que le reste de l'API répond. Un traitement long en cours ne les empêche pas.

## Projet ouvert

`GET /api/project` et `PUT /api/project/content` gardent leur forme. `content` contient `studies` et `active_study_id` à la place de `study`.

- `POST /api/model/unit` : quand le traitement réussit et que des zones interdites existent, elles sont mises à l'échelle et `revision` augmente.

## Préférences

`Preferences` gagne `force_unit`. Un fichier sans ce champ est lu avec sa valeur de départ.

## Dossier d'un projet

Voir [project-folder.md](../../003-projets-materiaux/contracts/project-folder.md). `schema_version` vaut 2. À l'ouverture d'un projet de la version 1, son fichier est gardé sous le nom `project.v1.json`.
