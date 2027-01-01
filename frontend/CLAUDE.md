# Frontend

À lire en plus du `CLAUDE.md` racine. React 19, Vite 8, TypeScript 5.9 strict, Tailwind 4.

## Conventions

- Appels à l'API : uniquement par `src/lib/api`, avec TanStack Query. Types générés, jamais recopiés.
- Zustand : état d'interface et étude en cours de modification. Ne pas y dupliquer les données du serveur.
- Un domaine = un dossier dans `src/features/`. Un domaine n'importe pas un autre domaine : ce qui est commun va dans `components/`, `viewer/` ou `lib/`.
- Textes : `t("domaine.cle")`. Nombres : fonctions de `src/lib/format`, qui gèrent virgule, unité et langue.
- Couleurs : jetons de thème Tailwind (`preserved`, `obstacle`, `support`, `load`, `accent`). Pas de valeur hexadécimale dans un composant.
- Icônes Lucide, toujours avec un libellé ou une infobulle.
- Images : version légère (WebP) dans `public/`, original dans `docs/images/`. Tout ce qui est dans `public/` est copié tel quel dans l'application.
- Écran d'accueil : seulement si l'adresse finit par `#start`, ajouté par le lanceur. Ouvrir l'adresse simple dans les tests et en développement.
- Action qui a besoin du moteur : `useEngineBlock` de `src/lib/engine` la grise et explique pourquoi. La vue 3D et les panneaux restent utilisables sans moteur.
- Réglage à conserver : champ de `Preferences` côté serveur, puis `src/lib/preferences`. Pas de `localStorage` : il est lié au port, qui peut changer.
- Action qui ne s'applique pas : la griser avec sa raison (`blocked` de `Button`, `ToolButton` et `ContextMenu`), ne pas la cacher.
- Panneau latéral : `components/SidePanel`, qui gère largeur, repli et fermeture. Son pied (`footer`) reste visible mais ne dépasse jamais les 2/5 du panneau : ce qui est long y défile. Entrée et Échap : `usePanelKeys`. Après un clic, Entrée valide le panneau au lieu de rappuyer sur le bouton.
- Saisie d'un nombre : `NumberField`, avec le texte tapé dans le formulaire et `parseNumber` pour le lire. Avant une perte : `Confirm`, à côté de ce qui est concerné.
- Liste qui défile d'elle-même vers ce qui est choisi : jamais quand la souris est sur son panneau (`data-panel-body`), sinon le second clic d'un double-clic tombe sur une autre ligne.
- Question sur un projet : `Dialog`, jamais pendant un calcul.
- Modifier l'étude : toujours par `changeStudy` de `lib/study/edit`, qui change l'étude active et passe par `lib/project/projectStore` pour l'historique et l'enregistrement. Un geste de l'utilisateur = un seul appel, sinon il faut plusieurs `Ctrl + Z` pour en revenir.
- Créer, dupliquer, supprimer ou afficher une étude : `lib/study/studies`. Une copie reçoit des identifiants neufs partout. Une réponse du moteur gardée en attendant la suivante (`placeholderData`) doit porter sur la même étude.
- Outil de l'étude : la saisie vit dans `lib/study/studyStore`, et ses faces sont la sélection elle-même (`hasFaces` dit s'il en a). Rien n'atteint l'étude avant `confirm`. La vue dessine `withInput` : l'étude avec ce qui est en train d'être saisi.
- Cas de charge affiché : `shownCase` de `lib/study/model`, qui retombe sur le premier cas. Ne pas lire `shownCaseId` seul : son cas a pu être supprimé ou annulé.
- Élément de l'étude : `elementsOf` les donne tous, `faceElementsOf` seulement ceux qui sont posés sur des faces. Une boîte interdite n'en a aucune.
- Zone interdite : `lib/study/obstacles` dit où elle est, comme `cylinder_ends` dans le moteur. Les mêmes cas (`backend/tests/fixtures/obstacles.json`) vérifient les deux.
- Matière conservée : `keptRegions` de `lib/study/preserved` réunit ce qui est choisi et ce qui l'est d'office. Le moteur en fait un maillage, jamais l'interface.
- Nom donné par l'utilisateur : `lib/format/naming` pour comparer et trouver un nom libre. Un nom par défaut est enregistré `null`, pour suivre la langue.
- Liste de contrôle : les règles sont dans le moteur, l'interface ne fait que traduire ses codes (`lib/study/checks`). Ne jamais refaire un contrôle ici. En attendant la réponse suivante, `withoutLost` retire ce qui parle d'un élément supprimé.
- Action qui ferait perdre un calcul (fermer, importer, changer l'unité) : `mayInterrupt` de `lib/engine/interruption` pose la question, annule et attend la fin. Le bouton utilise alors `useImportBlock({ canInterrupt: true })`, et reste actif pendant une analyse.
- Étape Calcul : `useShownAnalysis` de `lib/analysis` dit quelle analyse montrer, pour quel cas, et si elle est périmée. Cela se déduit de l'étude en cours (`isOutdated`), et n'est jamais enregistré. Un nouveau champ de l'étude doit être ajouté, ou non, à cette comparaison.
- Valeur calculée : `formatResult` (trois chiffres significatifs), jamais un nombre fixe de décimales.
- Point sondé : `lib/analysis/probe` garde un endroit de la pièce, relatif à l'origine de son maillage, et non un triangle : il survit à une nouvelle analyse. `useProbe` y lit les valeurs du cas affiché.
- Finesse d'un calcul : `useFineness` de `lib/analysis` donne la taille des voxels, la mémoire et ce qui est trop mince pour la qualité choisie. Une règle de finesse s'ajoute là, pas dans un panneau.
- `Ctrl + Z` hors d'un champ : Edge y annule la dernière frappe de la page. `UndoButtons` l'en empêche.

## Vue 3D

- Repère de la pièce : Z vers le haut, en mm, comme dans Fusion et les slicers. Régler l'axe vertical de la caméra une fois pour toutes, ne jamais pivoter la pièce.
- Navigation : molette pour zoomer vers le curseur, milieu pour déplacer, Maj + milieu pour tourner. Cube de vue : clic pour s'orienter, glisser pour tourner.
- Une seule géométrie fusionnée par pièce, avec une table de correspondance triangle vers face. Pas un objet par face.
- Désignation : `viewer/pickStore` garde ce qui est survolé et sélectionné, pour la vue et les panneaux. Les règles sont dans `lib/model/selection`. Tout y porte l'identifiant de la pièce : une nouvelle pièce repart sans sélection.
- `three-mesh-bvh` : garder `indirect: true`, sinon les triangles sont réordonnés et la table des faces devient fausse.
- Plan de coupe : ce qui reçoit la souris ignore le côté masqué (`sectionRaycast`). Le plan est décalé de 1/100 000 de la pièce : dix fois moins, il scintille ; dix fois plus, il ouvre les perçages qu'il frôle.
- Lumière directionnelle : hors du repère de la pièce, car elle vise l'origine du monde.
- Rendu à la demande (`frameloop="demand"`), pour laisser le processeur au calcul.
- `Canvas` : garder `resize={{ debounce: 0 }}`, sinon la vue traîne derrière le bord d'un panneau.
- Ce qui est dessiné change à chaque mouvement d'une poignée : seul ce qui bouge doit être refait. Composants de la vue en `memo`, listes inchangées gardées telles quelles.
- `Line` de drei : lui donner toujours le même tableau de points (`useMemo`). Avec un tableau neuf, même identique, il recompile son programme graphique : 9 ms par image.
- Couleurs en WebGL : `useThemeColors`, qui lit les jetons `--app-*` et suit le thème.
- Dessins posés sur la pièce : `overlay` de `Viewer`, avec les teintes des faces. Ils doivent laisser passer la souris (`raycast` vide), sinon la face de derrière ne peut plus être choisie.
- Ordre de dessin (`renderOrder`) : pièce et comptes de sa coupe 0, coupe et matière conservée 1, faces colorées 2, coupe de la matière conservée 2 et 3, zones interdites 4, flèches 5. Un dessin transparent passe toujours après un opaque.
- Poignées dans la vue : `TransformControls` de drei. Appeler `suspend` du `controller` pendant le geste, et `setOnHandle` quand la souris est dessus, sinon la face de derrière serait choisie. Avant de réagir à la souris, la pièce demande `isPicking`. Ses couleurs d'origine sont proches de celles des zones : `paint` lui donne celles du repère X, Y, Z.
- Question sur la forme de la pièce (« cette direction est-elle libre ? ») : `viewer/probe`, qui interroge la surface montrée.
- Couleur d'une face sous un dessin transparent : `PartView` redessine par-dessus les faces teintées, survolées ou choisies (`PartGeometry.copyOf`).
- Pièce colorée par valeur : `overlay.values` de `Viewer`, dessinée par `ValueSurface` à la place de la pièce. Les couleurs viennent de `viewer/colorScale`, et la légende utilise les mêmes. `isInert` : la souris ne désigne plus de face.
- Outil qui vise un point d'une pièce inerte : `overlay.onAim` de `Viewer` reçoit la ligne du regard, dans le repère du fichier. Avec un plan de coupe, n'en garder que `keptStretch`.
- Pièce déformée : `ValueGeometry.bend` est le seul nombre qui change, et `Motion` de `features/solve` est le seul à l'écrire. Tout ce qui est dessiné avec cette géométrie doit le lire (`bentBy` pour un matériau de three.js), avec `frustumCulled={false}`. Ce qui cherche un point sur la pièce passe par `bent` de `lib/analysis/deformation`.
- Marque et texte sur la surface colorée : `SurfaceMark` de `features/solve`. Il passe de l'autre côté au bord de la vue, pâlit derrière la pièce (`isInSight` de `viewer/probe`) et disparaît avec la partie coupée.
- Textes en 3D : `textTexture`, `Label`, ou `Html` de drei pour ce qu'un lecteur d'écran doit lire. Le `Text` de drei télécharge une police, or l'application est hors ligne.
- Cube de vue : forme et zones dans `cubeShape.ts`, aspect dans `CubeMaterial.tsx`. Les deux partagent la même formule.
- Libérer géométries et matériaux quand un modèle est remplacé.
- Vignette d'un projet : `viewer/thumbnail.ts`, dessinée dans une cible à part. `useThumbnail` l'envoie quand `needs_thumbnail` et `part_id` désignent la pièce montrée.
- Maillages et grands tableaux : hors de l'état React.

## Tests

- Vitest pour la logique : formats, stores, règles d'affichage, égalité des clés `fr` et `en`.
- Playwright pour les parcours principaux, dans Edge et sur la version construite : lancer `npm run build` avant. Pas de test au pixel près sur la vue 3D.
- Départ d'un parcours : `home` s'ouvre sur un projet, `start` sur l'accueil d'une application sans projet.
- Bouton « Annuler » dans un parcours : ajouter `exact: true`, car « Annuler la modification » est dans la barre d'application.
- Étape dans un parcours : `openStep(page, "Étude")`. Un projet s'ouvre toujours sur Modèle.
- Étude dans un parcours : `openStudy`, `fixWall`, `press10kg`, `slide` et `stretch` (tirer une poignée), `shareAround` (couleur dans la vue) et les zones de l'écran, dans `e2e/studies.ts`.
- Étude toute faite dans un parcours : `writeContent(app, change)` de `e2e/studies.ts` l'envoie au serveur, sans passer par l'écran.
- Pièces dans un parcours : `importPart`, `onScreen` (point de la pièce vers pixels) et `settled` de `e2e/parts.ts`. L'application est partagée : la pièce du test précédent peut être encore là.
- Parcours qui mesure une durée : mettre `{ tag: "@alone" }`, il passera seul, après tous les autres. Pour lancer seulement ceux-là : `npx playwright test --project=durations --no-deps`.
- Clic sur un bouton grisé : `click({ force: true })`, sinon Playwright attend qu'il devienne actif.
- Arrêter ou relancer l'application dans un parcours : `app.stop()`, `app.restart()`, `app.restartElsewhere()` de `e2e/fixtures.ts`. Ils empêchent les autres parcours de prendre l'adresse libérée.
