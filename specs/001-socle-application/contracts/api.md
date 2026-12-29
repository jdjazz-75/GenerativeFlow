# Contrat : API HTTP et SSE

Préfixe `/api`. Corps en JSON. Les schémas sont décrits dans [data-model.md](../data-model.md) ; la source de vérité est `backend/app/schemas/`.

| Méthode | Chemin | Corps | Réponse | Erreurs |
|---|---|---|---|---|
| GET | `/api/health` | | 200 `{ app: "generativeflow", version, instance_id }` | |
| GET | `/api/system` | | 200 `SystemInfo` | |
| POST | `/api/system/open-logs` | | 204, ouvre le dossier dans l'Explorateur | |
| GET | `/api/preferences` | | 200 `Preferences` | |
| PUT | `/api/preferences` | `Preferences` | 200 `Preferences` | 422 `invalid_request` |
| POST | `/api/jobs` | `{ kind: "demo" }` | 202 `Job` | 409 `job_busy` |
| GET | `/api/jobs/{id}` | | 200 `Job` | 404 `job_not_found` |
| POST | `/api/jobs/{id}/cancel` | | 202 `Job` | 404 `job_not_found` |
| GET | `/api/events` | | flux SSE de `EngineEvent` | |

Règles :

- Toute erreur a la forme `{ code, params }`, avec un `code` de l'énumération `ErrorCode`.
- Annuler un traitement déjà terminé n'est pas une erreur : la réponse contient son état final.
- `Host` doit être `127.0.0.1` ou `localhost`, sinon 403 `forbidden_origin`. Une requête autre que GET, HEAD ou OPTIONS dont l'`Origin` diffère de `Host` reçoit 403 `forbidden_origin`.
- Aucune page d'un autre site ne peut afficher l'application dans un cadre (`frame-ancestors 'none'`, `X-Frame-Options: DENY`).
- Les autres chemins servent l'interface. Un chemin `/api/...` inconnu reçoit 404 `not_found`, jamais la page de l'interface.

## Flux `/api/events`

- Un premier message part dès la connexion, avec l'état complet.
- Ensuite, un message à chaque changement (10 par seconde au plus), et au moins un par seconde sans changement.
- Un état intermédiaire très bref peut être sauté ; l'état final est toujours transmis.
