# Feature 009 — Commandes Spec Kit : Contraintes d'impression FDM

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 008-verification-resistance est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 009, nom court : contraintes-fdm. Le besoin complet est dans features/009-contraintes-fdm/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 épaisseur minimale et analyse des supports ; P2 limitation des porte-à-faux ; P3 symétrie et rigidité selon les couches.
```

Résultat attendu : branche `009-contraintes-fdm` et `specs/009-contraintes-fdm/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier la mesure de l'épaisseur minimale, le traitement des zones conservées en porte-à-faux, et la symétrie d'une pièce qui ne l'est pas.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Épaisseur minimale : rayon de filtre lié à l'épaisseur, avec projection. Étudier l'approche robuste (érodé, dilaté) dans research.md, et mesurer son surcoût.
- Porte-à-faux : filtre de fabrication additive de Langelaar (2017), couche par couche, avec sa sensibilité adjointe. Vérifier la dérivée par différences finies.
- Ce filtre suppose des couches alignées sur la grille : les six directions suffisent, pas de sens en biais.
- Symétrie : moyenne des densités et des sensibilités par miroir. Centrer la grille sur le plan de symétrie.
- Rigidité selon les couches : matrice élémentaire isotrope transverse. Seule la matrice de l'élément change, le solveur reste identique.
- Analyse des supports : angle des normales du maillage final, hors contact avec le plateau.
- Test de non-régression : sans contrainte, résultat identique à celui de la feature 006.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Traite chaque contrainte séparément, puis teste les combinaisons.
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

- [ ] Comparer l'équerre avec et sans limitation des porte-à-faux dans le slicer
- [ ] Mesurer le bras le plus fin
- [ ] Imprimer la version sans support
- [ ] Combiner symétrie et porte-à-faux

```powershell
git add -A
git commit -m "feat: 009-contraintes-fdm"
git switch main
git merge --no-ff 009-contraintes-fdm
```
