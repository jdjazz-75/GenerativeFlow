# Feature 001 — Commandes Spec Kit : Socle de l'application

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- Le premier commit est fait (sinon Spec Kit ne peut pas créer de branche à partir de `main`) :

```powershell
git add -A
git commit -m "chore: preparation du projet"
```

- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 001, nom court : socle-application. Le besoin complet est dans features/001-socle-application/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 démarrage et disposition de l'interface ; P2 traitements longs et état du moteur ; P3 langues, thème et panneaux mémorisés.
```

Résultat attendu : branche `001-socle-application` et `specs/001-socle-application/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier le comportement quand le port est occupé, l'arrêt de l'application, et ce que montre l'interface quand le moteur ne répond plus.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Backend dans backend/app (FastAPI, Uvicorn sur 127.0.0.1) et backend/engine (Python pur, vide pour l'instant). Un pyproject.toml, un environnement backend/.venv, des versions figées.
- Frontend dans frontend/ (Vite 8, React 19, TypeScript 5.9, Tailwind 4). Les dossiers contiennent déjà un CLAUDE.md : créer les fichiers à la main, sans l'assistant de Vite.
- En production, FastAPI sert frontend/dist : un seul processus serveur et un seul port. En développement, Vite relaie /api.
- Traitements longs : un gestionnaire de jobs dans app/jobs, un processus de travail unique (multiprocessing, méthode spawn), progression par SSE, annulation coopérative puis arrêt forcé après 2 s.
- Limiter Numba à (nombre de fils - 2). Compiler le noyau de calcul au premier lancement, en arrière-plan, avec cache sur disque.
- Erreurs : une exception applicative unique avec code et paramètres ; le frontend traduit.
- Types TypeScript générés par openapi-typescript, client openapi-fetch. Un script échoue si les types ne sont pas à jour.
- start.bat appelle start.ps1, compatible Windows PowerShell 5.1.
```

## 4. Tasks

```text
/speckit-tasks Rédige en français. Les tests sont demandés pour chaque user story et s'écrivent avant le code. Termine par une tâche de mise à jour de la documentation et une tâche qui rejoue quickstart.md.
```

## 5. Analyze

```text
/speckit-analyze
```

Corriger les points « critical » et « high » avant de coder : « Applique les corrections proposées dans spec.md, plan.md et tasks.md ».

## 6. Implement

```text
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Commence par la structure et un aller-retour complet interface, API, processus de travail, avant de soigner l'interface.
```

Après essai, continuer :

```text
/speckit-implement Continue avec les user stories suivantes, en t'arrêtant après chacune.
```

## 7. Converge

```text
/speckit-converge
```

Si des tâches ont été ajoutées à `tasks.md` : relancer `/speckit-implement`, puis `/speckit-converge`, jusqu'à ce que rien ne soit ajouté.

## 8. Valider et fusionner

- [ ] Double-cliquer sur `start.bat` : l'interface s'ouvre
- [ ] Tourner, zoomer et déplacer la grille comme dans Fusion
- [ ] Lancer la démonstration, l'annuler, la relancer et tuer le processus Python de calcul
- [ ] Passer en anglais et en thème sombre, fermer, relancer

```powershell
git add -A
git commit -m "feat: 001-socle-application"
git switch main
git merge --no-ff 001-socle-application
```
