# Feature 011 — Commandes Spec Kit : Finitions et confort

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 010-variantes-comparaison est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 011, nom court : finitions. Le besoin complet est dans features/011-finitions/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 remplacer le modèle STEP ; P2 exemples, prise en main et raccourcis ; P3 fiche de résultat et entretien.
```

Résultat attendu : branche `011-finitions` et `specs/011-finitions/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier les priorités réelles après plusieurs semaines d'usage, et les cas où une face est modifiée plutôt que déplacée.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Rattachement des faces : comparer les signatures stockées depuis la feature 002 (type, rayon, aire, axe, centre) et résoudre par affectation optimale (scipy.optimize.linear_sum_assignment) avec un seuil de confiance.
- Montrer le résultat du rattachement avant de l'appliquer.
- Exemples générés par script build123d, stockés avec l'application.
- Fiche de résultat : une page HTML avec images intégrées, sans moteur PDF.
- Raccourci Windows créé par un script PowerShell compatible 5.1.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Livre chaque user story séparément : elles sont indépendantes.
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

- [ ] Modifier la pièce dans Fusion, puis remplacer le modèle
- [ ] Faire essayer l'application à quelqu'un, sans l'aider
- [ ] Ouvrir la fiche de résultat hors ligne et l'imprimer

```powershell
git add -A
git commit -m "feat: 011-finitions"
git switch main
git merge --no-ff 011-finitions
```
