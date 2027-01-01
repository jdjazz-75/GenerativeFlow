# Contrat : API HTTP

Complète les contrats des features [002](../../002-import-step-visualisation/contracts/api.md), [003](../../003-projets-materiaux/contracts/api.md) et [004](../../004-definition-etude/contracts/api.md) : mêmes règles de sécurité et même forme d'erreur. Schémas et codes dans [data-model.md](../data-model.md).

## Vérification

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/verification` | | 200 `Verification` ou `null` | |
| POST | `/api/verification` | | 202 `Job` | 409 `job_busy` |

- Aucun projet n'a besoin d'être ouvert.
- Une vérification terminée est enregistrée, même si un cas est hors tolérance ou n'aboutit pas. Le travail finit alors en échec, avec `verification_failed` et le premier cas concerné.
- Une vérification annulée ou interrompue laisse la précédente en place.

## Analyses du projet ouvert

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/analyses` | | 200 liste de `Analysis` | |
| POST | `/api/analyses` | `{ part_id, study, quality }` | 202 `Job` | 409 `job_busy`, `model_changed`, `out_of_memory` ; 422 `invalid_request` |
| GET | `/api/analyses/{id}/surface` | | 200 `application/octet-stream` | 404 `analysis_not_found` |

- Sans projet ouvert, la liste des analyses est vide.
- L'étude envoyée est celle de l'écran, peut-être pas encore enregistrée. Le moteur refait le contrôle de la feature 004 et finit en échec, avec `study_not_ready`, s'il reste une erreur bloquante.
- L'étude est figée au lancement : la modifier ensuite ne change rien au travail.
- `surface` ne change jamais pour un `id` donné : le navigateur peut la garder. Format : [surface.md](surface.md).
- `id` est cherché dans la liste des analyses, et ne sert jamais à fabriquer un chemin.

## Finesse (user story 5)

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/analyses/qualities` | | 200 liste de `QualityInfo` | 409 `model_changed` sans pièce ouverte |
| POST | `/api/study/walls` | `{ part_id }` | 200 `WallReport` | comme `/api/study/check` |

- `qualities` donne les quatre qualités, de la plus grossière à la plus fine, avec la mémoire libre à cet instant. L'interface la redemande à la fin d'un calcul et au retour sur la page.
- Une qualité hors de portée est aussi refusée au lancement, avec `out_of_memory` : la mémoire libre a pu changer depuis.
- `walls` ne dépend que de la pièce : l'interface ne le demande qu'une fois.

## Progression

`GET /api/events` gagne `analysis_revision`. `POST /api/jobs/{id}/cancel` annule une vérification ou une analyse, comme les autres travaux.
