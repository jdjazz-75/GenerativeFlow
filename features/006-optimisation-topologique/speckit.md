# Feature 006 — Commandes Spec Kit : Optimisation topologique

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 005-analyse-statique est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 006, nom court : optimisation-topologique. Le besoin complet est dans features/006-optimisation-topologique/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 générer une forme avec choix de la qualité et durée estimée ; P2 suivi en direct, arrêter et garder, annuler ; P3 affiner, historique des résultats, seuil de matière.
```

Résultat attendu : branche `006-optimisation-topologique` et `specs/006-optimisation-topologique/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier le calcul de la durée estimée, ce que devient un résultat quand l'étude change, et ce que « Arrêter et garder » garantit.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Méthode SIMP (pénalisation 3), filtre de sensibilité, mise à jour par critère d'optimalité, somme pondérée des cas de charge. Référence : fonction optimize de prototypes/solver_multigrid.py.
- Masse visée calculée sur le volume de départ, zones conservées comprises.
- Tolérance du solveur à 1e-3 pendant l'optimisation, redémarrage à chaud d'une étape à l'autre.
- Accélérer par calcul progressif : optimiser d'abord sur une grille grossière, puis repartir de cette forme. C'est aussi le mécanisme du bouton « Affiner ». Mesurer le gain, et ne le garder que s'il est réel.
- Projection de type Heaviside en fin de calcul pour réduire les zones grises.
- Durée estimée = vitesse mesurée x voxels x cas de charge x itérations internes. Au début du calcul, les itérations internes sont environ deux fois plus nombreuses : en tenir compte.
- Aperçu en direct : maillage grossier au plus toutes les 2 s, produit par le processus de calcul.
- Résultat enregistré : densités en float16 compressées, réglages complets, courbe de convergence.
- Durées à viser ou à battre, mesurées ou extrapolées dans docs/etude-technique.md.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Fais valider visuellement la forme de l'équerre de référence avant de passer à la deuxième user story.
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

- [ ] Générer l'équerre en Aperçu, puis en Standard : comparer durée réelle et durée annoncée
- [ ] Arrêter et garder à mi-parcours
- [ ] Fermer l'onglet pendant le calcul, puis le rouvrir
- [ ] Regarder si le PC reste fluide pendant un calcul Fin

```powershell
git add -A
git commit -m "feat: 006-optimisation-topologique"
git switch main
git merge --no-ff 006-optimisation-topologique
```
