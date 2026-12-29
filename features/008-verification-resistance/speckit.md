# Feature 008 — Commandes Spec Kit : Vérification de la résistance

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 007-geometrie-export est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 008, nom court : verification-resistance. Le besoin complet est dans features/008-verification-resistance/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 coefficient de sécurité et point faible ; P2 sens d'impression et résistance entre couches ; P3 remplissage partiel et proposition de relance.
```

Résultat attendu : branche `008-verification-resistance` et `specs/008-verification-resistance/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier l'exclusion des pics de contrainte, la règle pour la traction entre couches, et le coefficient lié au remplissage.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Re-voxeliser la géométrie finale et réutiliser le solveur de la feature 005.
- Deux critères, on garde le pire : von Mises contre la résistance dans le plan, et traction perpendiculaire aux couches contre la résistance entre couches.
- Pics : exclure les voxels à moins de 2 voxels d'une fixation ou d'un effort, puis prendre un centile élevé (99,5 par exemple). Justifier la valeur dans research.md et l'afficher.
- Les six sens d'impression se comparent à partir du même champ de contraintes : un seul calcul suffit.
- Remplissage partiel : coefficient simple et prudent, documenté avec ses sources. Pas de simulation du remplissage.
- Tests : barre en traction dans les six directions, linéarité, forme trop fine.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Relis avec un œil critique tous les textes affichés : aucun ne doit laisser croire à une garantie.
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

- [ ] Vérifier l'équerre imprimée et comparer avec un essai réel de charge
- [ ] Changer le sens d'impression et observer le coefficient
- [ ] Suivre la proposition « relancer » et contrôler l'amélioration

```powershell
git add -A
git commit -m "feat: 008-verification-resistance"
git switch main
git merge --no-ff 008-verification-resistance
```
