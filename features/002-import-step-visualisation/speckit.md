# Feature 002 — Commandes Spec Kit : Import STEP et visualisation

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 001-socle-application est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 002, nom court : import-step-visualisation. Le besoin complet est dans features/002-import-step-visualisation/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 importer et voir la pièce ; P2 sélectionner des faces et des perçages ; P3 plan de coupe, faces semblables et tangentes.
```

Résultat attendu : branche `002-import-step-visualisation` et `specs/002-import-step-visualisation/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier les fichiers à plusieurs solides, les pièces à l'unité douteuse, et la définition d'un perçage (traversant, borgne, fraisé).
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Lecture par build123d.import_step dans le processus de travail, jamais dans l'API : un plantage du noyau CAO ne doit pas arrêter le serveur.
- Tessellation face par face (tolérance 0,05 mm, 0,2 rad). Référence : prototypes/step_pipeline.py, fonction face_mesh.
- Une géométrie fusionnée pour l'affichage, avec une table « plage de triangles vers numéro de face ». Une seule géométrie, pas un objet par face.
- Transfert en binaire (positions, normales, index) et métadonnées en JSON.
- Sélection par lancer de rayon avec three-mesh-bvh, surbrillance par attribut de sommet.
- Perçage : cylindres coaxiaux de même rayon, matière à l'extérieur. Regrouper les demi-cylindres. Garder axe, rayon et longueur : ils serviront à la feature 007.
- Le numéro de face est stable pour un même fichier STEP. Stocker aussi une signature (type, aire, centre, normale ou axe) pour la feature 011.
- Pièces de test générées par build123d dans backend/tests/fixtures : bloc percé, équerre, pièce à congés, deux solides, coque ouverte, fichier en pouces.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Vérifie l'affichage d'une vraie pièce dès la fin de la première user story.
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

- [ ] Exporter une pièce de Fusion en STEP et l'importer : comparer dimensions et volume
- [ ] Cliquer sur un perçage : le diamètre est juste
- [ ] Importer un STL, puis un fichier texte renommé en .step
- [ ] Importer une pièce contenant deux corps

```powershell
git add -A
git commit -m "feat: 002-import-step-visualisation"
git switch main
git merge --no-ff 002-import-step-visualisation
```
