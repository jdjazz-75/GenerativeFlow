# Feature 004 — Commandes Spec Kit : Définition de l'étude

Besoin : [features.md](features.md). Les commandes se copient telles quelles dans Claude Code.
Le déroulement général est expliqué dans [docs/feuille-de-route.md](../../docs/feuille-de-route.md).

Avant de commencer :

- La feature 003-projets-materiaux est validée et fusionnée dans `main`
- Une nouvelle conversation Claude Code est ouverte (`/clear`)

## 1. Specify

```text
/speckit-specify Feature 004, nom court : definition-etude. Le besoin complet est dans features/004-definition-etude/features.md et le contexte commun dans features/000-general/features.md : lis les deux. Rédige la spec en français, sans choix technique. Chaque règle et chaque critère d'acceptation du besoin doit se retrouver dans une exigence FR ou un critère SC. Priorités : P1 fixations, un effort, contrôle avant calcul ; P2 plusieurs cas de charge et zones conservées ; P3 zones interdites et plusieurs études.
```

Résultat attendu : branche `004-definition-etude` et `specs/004-definition-etude/spec.md`.

## 2. Clarify

```text
/speckit-clarify Pose tes questions en français, avec une réponse recommandée pour chacune. Regarde en particulier la direction d'un effort sur un perçage, l'appui glissant sur une face courbe, et le sens exact de l'importance d'un cas de charge.
```

## 3. Plan

```text
/speckit-plan Rédige en français. Respecte la pile technique de la constitution et réutilise le code existant avant d'en créer. Orientations :
- Modèle d'étude dans app/schemas, converti en structures simples pour engine/ : le moteur ne reçoit que des N, des mm et des MPa.
- Règles de contrôle dans engine/validation, fonctions pures renvoyant des codes. L'interface les affiche, elle ne les recopie pas.
- Pièce libre de bouger : vérifier le rang des mouvements d'ensemble (6 degrés de liberté) bloqués par les fixations, sans lancer de calcul.
- Zones conservées, interdites et flèches dessinées côté client, à partir des axes et rayons fournis par la feature 002.
- Poignées de manipulation : TransformControls de drei.
- Force sur un perçage : dans le plan perpendiculaire à l'axe ou le long de l'axe ; répartition uniforme sur la face.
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
/speckit-implement Réalise la mise en place, les fondations et la user story P1, puis arrête-toi et dis-moi comment l'essayer. Valide la liste de contrôle avec des études volontairement fausses avant de peaufiner les outils 3D.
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

- [ ] Définir une équerre : 2 perçages fixés, 10 kg sur le plateau, un choc latéral
- [ ] Remplacer 10 kg par 98,1 N
- [ ] Supprimer les fixations : le calcul se bloque et la liste de contrôle mène au bon outil
- [ ] Fermer, rouvrir : tout est là

```powershell
git add -A
git commit -m "feat: 004-definition-etude"
git switch main
git merge --no-ff 004-definition-etude
```
