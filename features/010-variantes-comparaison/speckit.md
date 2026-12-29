# Feature 010 — Commandes Spec Kit : Variantes et comparaison

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 009-contraintes-fdm est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 010, nom court : variantes-comparaison. Le besoin complet est dans features/010-variantes-comparaison/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 préparer et calculer une série ; P2 tableau, graphique et filtres ; P3 vues synchronisées et reprise après arrêt.
```

Résultat attendu : branche `010-variantes-comparaison` et `specs/010-variantes-comparaison/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier les combinaisons inutiles à écarter, la reprise après un arrêt, et la place disque prise par les résultats.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Réutiliser le gestionnaire de jobs de la feature 001 avec une file enregistrée sur disque. Un calcul à la fois : il occupe déjà tous les cœurs utiles.
- Une variante est un résultat ordinaire (features 006 à 009) avec un lien vers sa série. Aucun nouveau format.
- Partager entre variantes ce qui ne change pas : voxelisation, et premier calcul de la pièce pleine.
- Meilleurs compromis : front de Pareto sur la masse et le coefficient de sécurité, calculé côté serveur.
- Quatre vues : un seul canevas WebGL avec la View de drei, et des maillages allégés.
- Graphique en SVG simple. Pas de bibliothèque de graphiques, sauf besoin démontré.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Teste la reprise après arrêt brutal avant de travailler sur la comparaison.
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

- [ ] Lancer 6 variantes et laisser tourner sans intervenir
- [ ] Couper l'application pendant la troisième, puis relancer
- [ ] Trouver la plus légère avec un coefficient d'au moins 2
- [ ] Comparer PLA et PETG côte à côte

```powershell
git add -A
git commit -m "feat: 010-variantes-comparaison"
git switch main
git merge --no-ff 010-variantes-comparaison
```
