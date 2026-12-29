# Feature 003 — Commandes Spec Kit : Projets et matériaux

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 002-import-step-visualisation est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 003, nom court : projets-materiaux. Le besoin complet est dans features/003-projets-materiaux/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 enregistrer et rouvrir un projet ; P2 bibliothèque de matériaux ; P3 annuler et rétablir, vignettes.
```

Résultat attendu : branche `003-projets-materiaux` et `specs/003-projets-materiaux/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier la mise à jour des anciens projets, les noms de projet interdits sous Windows, et le lien entre la bibliothèque et une étude existante.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Pas de base de données. Un projet = un dossier avec project.json (versionné par schema_version), model.step, thumbnail.png et results/.
- Écriture sûre : fichier temporaire puis remplacement atomique (os.replace). Garder une copie de la version précédente.
- Schémas Pydantic pour le contenu de project.json. Une fonction de migration par changement de version, testée avec un fichier réel.
- Emplacement par défaut lu depuis le dossier Documents réel de Windows (il peut être redirigé vers OneDrive), réglable dans les paramètres.
- Suppression vers la corbeille avec send2trash.
- Valider les noms et refuser tout chemin sortant du dossier des projets.
- Annuler et rétablir : pile d'états de l'étude dans le store Zustand, enregistrement différé de 1 s.
- Vignette capturée depuis la vue 3D.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Écris d'abord les tests d'écriture interrompue et de fichier endommagé.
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

- [ ] Créer un projet, tuer l'application, relancer : rien n'est perdu
- [ ] Copier le dossier d'un projet ailleurs et l'ouvrir
- [ ] Modifier le PLA dans la bibliothèque : l'étude existante ne change pas
- [ ] Abîmer project.json à la main : l'accueil l'explique et les autres projets s'ouvrent

```powershell
git add -A
git commit -m "feat: 003-projets-materiaux"
git switch main
git merge --no-ff 003-projets-materiaux
```
