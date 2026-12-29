# Feature 005 — Commandes Spec Kit : Moteur de calcul et analyse statique

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 004-definition-etude est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 005, nom court : analyse-statique. Le besoin complet est dans features/005-analyse-statique/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 moteur validé sur les cas de référence ; P2 lancer l'analyse et voir déplacement et contrainte ; P3 sonde, déformée animée, avertissements de finesse.
```

Résultat attendu : branche `005-analyse-statique` et `specs/005-analyse-statique/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier la définition de la contrainte affichée, le traitement des pics au bord des fixations, et le lien entre finesse et avertissements.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Partir de prototypes/solver_multigrid.py : éléments cubiques, produit matrice-vecteur sans assemblage (Numba, 8 couleurs), gradient conjugué préconditionné par multigrille géométrique. Réécrire proprement dans engine/fem, avec des tests, sans importer le prototype.
- Compilation Numba, reportée de la feature 001 : compiler les noyaux en arrière-plan dans le processus de calcul au premier lancement, avec cache sur disque, sans retarder l'affichage de l'interface. Le nombre de fils est déjà limité à (fils - 2) dans app/jobs/worker.py, avant tout import du moteur.
- Fixations par ressorts raides et non par élimination : c'est ce qui rend la multigrille fiable avec de petits perçages. Raideur du prototype : 1000 x E x h.
- Dimensions de grille multiples de 16 pour permettre 4 à 5 niveaux.
- Voxelisation par lancer de rayons en colonnes (prototypes/step_pipeline.py, fonction voxelize). Décaler les rayons d'une fraction infime pour ne pas toucher les arêtes.
- Rattacher les faces aux voxels par distance à des points échantillonnés sur la tessellation.
- Contraintes de von Mises au centre des voxels, reportées sur la surface par interpolation.
- Tests de référence dans backend/tests/validation : poutre (Timoshenko), barre, plaque percée, équilibre des réactions, comparaison avec un solveur direct SciPy sur une petite grille, pièce tournée de 90 degrés.
- Mesurer la vitesse du PC (secondes par voxel, par cas et par itération interne) et la stocker : la feature 006 s'en sert pour estimer les durées.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. N'écris aucune interface avant que tous les tests de référence passent.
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

- [ ] Lancer `pytest backend/tests/validation -v` et lire les écarts
- [ ] Analyser une équerre pleine : la déformée va dans le bon sens
- [ ] Doubler l'effort : le déplacement double
- [ ] Annuler un calcul en cours

```powershell
git add -A
git commit -m "feat: 005-analyse-statique"
git switch main
git merge --no-ff 005-analyse-statique
```
