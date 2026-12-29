# Feature 007 — Commandes Spec Kit : Géométrie finale et export

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 006-optimisation-topologique est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 007, nom court : geometrie-export. Le besoin complet est dans features/007-geometrie-export/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 géométrie finale et export 3MF ; P2 STEP allégé pour Fusion ; P3 réglage du lissage, STL, ouverture dans le slicer.
```

Résultat attendu : branche `007-geometrie-export` et `specs/007-geometrie-export/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier ce qu'on fait d'une zone conservée isolée, le nom des fichiers, et l'écart acceptable du STEP allégé.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Chaîne vérifiée dans prototypes/step_pipeline.py : marching cubes, lissage de Taubin, union avec les zones conservées exactes, intersection avec la pièce d'origine, simplification. Les opérations booléennes passent par manifold3d.
- L'intersection avec la pièce d'origine rend les perçages et les plats exacts. Ne jamais lisser après cette étape.
- Marching cubes : l'inversion des axes z, y, x retourne les triangles. Vérifier que le volume est positif.
- Zones conservées reconstruites depuis les faces du STEP (décalage de l'épaisseur choisie), pas depuis les voxels. Le prototype ne traite que les cylindres dans l'axe : généraliser aux axes quelconques et aux faces planes.
- 3MF écrit avec lib3mf, unité en millimètres. trimesh ne sait pas écrire de 3MF sans lxml.
- STEP allégé : fast-simplification, puis solide à facettes par build123d, puis fusion des facettes coplanaires si elle réduit le fichier. Repère mesuré : 5 000 facettes = 12,6 Mo et environ 6 s ; 20 000 = 52 Mo et 17 s.
- Relire chaque STEP écrit et comparer son volume avant de l'annoncer réussi.
- Contrôle d'un perçage : intersection avec un cylindre légèrement plus petit = volume nul ; anneau autour = 100 % plein.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. À la fin de la première user story, demande un essai réel dans le slicer avant de continuer.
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

- [ ] Ouvrir le 3MF dans le slicer : bonne échelle, aucune réparation
- [ ] Ouvrir le STEP allégé dans Fusion : c'est un solide
- [ ] **Imprimer la pièce** et y passer les vis
- [ ] Noter ce qui a gêné, avant de démarrer la feature 008

```powershell
git add -A
git commit -m "feat: 007-geometrie-export"
git switch main
git merge --no-ff 007-geometrie-export
```
