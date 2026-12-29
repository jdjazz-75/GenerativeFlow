# Modèle de données : Socle de l'application

## Job (traitement)

| Champ | Type | Règle |
|---|---|---|
| `id` | texte | Unique, généré par le serveur, jamais affiché |
| `kind` | `demo` | Une valeur par type de traitement ; les features suivantes en ajoutent |
| `status` | voir états | |
| `progress` | 0 à 1 | Ne diminue jamais ; vaut 1 seulement si `succeeded` |
| `stage` | `JobStage` ou vide | Étape courante. Énumération fermée, traduite par le frontend ; un code inconnu du moteur est noté au journal et ignoré |
| `result` | objet ou vide | Rempli seulement si `succeeded` |
| `error` | `ErrorInfo` ou vide | Rempli seulement si `failed` |

États :

```text
queued ──► running ──► succeeded
   │          │  └────► failed      (erreur du moteur, ou processus mort)
   │          ▼
   │       cancelling ─► cancelled   (coopératif, ou forcé après 1,5 s)
   └──────────────────► cancelled   (annulé avant d'avoir commencé)
```

- `queued` : le processus de calcul n'est pas encore prêt.
- Un seul job non terminé à la fois. Le dernier job terminé reste consultable jusqu'au suivant.
- Un état final (`succeeded`, `failed`, `cancelled`) ne change plus.
- Si le traitement se termine alors que l'annulation est demandée, l'état final est `cancelled`.
- Si le processus meurt pendant `cancelling`, l'état final est `cancelled`.

## EngineEvent (message du flux)

| Champ | Type | Règle |
|---|---|---|
| `instance_id` | texte | Change à chaque démarrage du serveur |
| `job` | `Job` ou vide | Job en cours, ou dernier job terminé |

Côté frontend, l'état de connexion vaut `connecting`, `ready` ou `lost`. Si un job était actif et que l'`instance_id` change, l'interface annonce que ce traitement est perdu.

## Preferences

| Champ | Type | Défaut |
|---|---|---|
| `language` | `fr`, `en` | `fr` |
| `theme` | `light`, `dark`, `system` | `light` |
| `left_panel`, `right_panel` | `{ width, collapsed }` | `{ 260, false }`, `{ 300, false }` |

- `width` : 200 à 480 px.
- Fichier absent, illisible ou invalide : valeurs par défaut, et une ligne dans le journal.
- Écriture par fichier temporaire puis remplacement.

## SystemInfo

| Champ | Type |
|---|---|
| `version` | texte |
| `cpu_name` | texte |
| `memory_gb` | nombre |
| `cpu_threads`, `cpu_threads_used` | entiers ; utilisés = présents - 2, au moins 1 |
| `log_dir` | chemin du dossier du journal |

## ErrorInfo

| Champ | Type | Règle |
|---|---|---|
| `code` | `ErrorCode` | Énumération fermée, traduite par le frontend |
| `params` | dictionnaire texte → texte ou nombre | Valeurs insérées dans la traduction |

| Code | Cas |
|---|---|
| `job_busy` | Un traitement est déjà en cours |
| `job_not_found` | Traitement inconnu (serveur relancé entre-temps) |
| `job_failed` | Erreur inattendue dans le moteur, ou code d'erreur absent de cette liste |
| `worker_crashed` | Le processus de calcul s'est arrêté |
| `forbidden_origin` | Requête venant d'un autre site |
| `invalid_request` | Données refusées par le schéma |
| `not_found` | Adresse d'API inconnue |
| `internal_error` | Toute autre erreur du serveur |

## Fichiers

```text
%LOCALAPPDATA%\GenerativeFlow\
├── preferences.json
├── runtime.lock        verrou d'instance unique
├── runtime.json        port et instance_id du serveur en cours
└── logs\
    ├── app.log         serveur,  1 Mo × 5
    └── worker.log      processus de calcul, 1 Mo × 5
```
