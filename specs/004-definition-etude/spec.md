# Feature Specification: Définition de l'étude

**Feature Branch**: `004-definition-etude`

**Created**: 2026-12-31

**Status**: Draft

**Input**: `features/004-definition-etude/features.md`, avec le contexte commun `features/000-general/features.md`

## Résumé

L'utilisateur dit ce que sa pièce doit supporter : où elle est fixée, quels efforts elle reçoit, ce qui doit rester intact et combien de matière garder. Une liste de contrôle lui dit à tout moment ce qui manque ou ce qui n'a pas de sens, avant tout calcul.

Dans ce document, une **étude** réunit la matière, la masse visée, les fixations, les cas de charge, les zones conservées et les zones interdites. Un **élément** est l'une de ces fixations, l'un de ces efforts ou l'une de ces zones. Un **outil** est le panneau qui crée ou modifie un élément. L'**étude active** est celle qui est affichée et modifiée, quand un projet en a plusieurs.

## Clarifications

### Session 2026-12-31

- Q: Que propose l'outil Effort sur un perçage, à la place de « perpendiculaire à la face » ? → A: « Dans l'axe du perçage ». X, Y, Z et le vecteur libre restent disponibles pour un effort de côté.
- Q: Que bloque un appui glissant sur une face courbe ? → A: Chaque point de la face est bloqué perpendiculairement à la surface, quelle que soit la face. Dans un perçage, la pièce peut tourner autour de l'axe et glisser le long.
- Q: Que veut dire l'importance d'un cas de charge ? → A: Un poids de 0,1 à 10 dans la recherche de la forme : un cas à 2 compte deux fois plus qu'un cas à 1. Elle ne change ni les efforts, ni la vérification de la résistance.
- Q: Où se place le cylindre interdit créé sur un perçage ? → A: Il part du bord du perçage et va vers l'extérieur, là où passent la tête de vis et l'outil. Un bouton le met de l'autre côté, et sa position reste réglable.
- Q: Que faire d'un effort perpendiculaire à plusieurs faces qui ne regardent pas du même côté ? → A: Le refuser, avec le conseil de choisir X, Y, Z ou un vecteur, ou de faire un effort par face. La valeur saisie reste toujours la force totale reçue par la pièce.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Décrire une étude simple et savoir si elle est prête (Priority: P1)

L'utilisateur ouvre l'étape Étude, fixe deux perçages, pose 10 kg sur le plateau de son équerre et choisit la masse à garder. La liste de contrôle passe au vert, ou lui dit ce qui manque et l'y amène.

**Why this priority**: c'est le minimum pour lancer un calcul. Sans fixation, sans effort ou avec une pièce libre de bouger, les features 005 et 006 ne donneraient qu'un résultat faux.

**Independent Test**: importer une équerre, fixer deux perçages, appliquer 10 kg sur une face, vérifier que l'étude est prête. Supprimer les fixations, vérifier que le calcul est bloqué et que la liste mène à l'outil Fixation. Fermer, rouvrir, tout retrouver.

**Acceptance Scenarios**:

1. **Given** une pièce importée, **When** l'utilisateur ouvre l'étape Étude, **Then** il voit une étude en PLA, à 30 % de masse visée, avec un cas de charge vide, et la liste de contrôle réclame une fixation et un effort.
2. **Given** deux perçages sélectionnés, **When** il ouvre l'outil Fixation et valide, **Then** une fixation de type « fixe » est créée sur ces perçages, dessinée en violet avec un cadenas, et ajoutée au navigateur.
3. **Given** l'outil Effort ouvert, **When** il choisit une face plane, saisit 10 kg et valide, **Then** un effort de 98,1 N qui appuie sur cette face est créé, dessiné par une flèche orange.
4. **Given** un effort de 10 kg, **When** il affiche l'unité N, **Then** il lit 98,1 N, et l'étude n'a pas changé.
5. **Given** l'outil Effort ouvert, **When** il choisit la direction X, Y, Z ou un vecteur libre, puis « Inverser », **Then** la flèche suit aussitôt dans la vue 3D. Sur un perçage, « Dans l'axe du perçage » remplace « perpendiculaire à la face ».
6. **Given** l'étape Étude, **When** il change la masse visée, **Then** la masse estimée en grammes se met à jour pendant la saisie.
7. **Given** une étude sans fixation, **When** il regarde la liste de contrôle, **Then** le manque est signalé comme bloquant, l'étape Calcul est grisée avec la raison, et un clic sur la ligne ouvre l'outil Fixation.
8. **Given** un seul appui glissant sur une face plane, **When** il regarde la liste, **Then** elle signale que la pièce est libre de bouger et dit dans quel sens.
9. **Given** un outil ouvert, **When** il fait Échap ou « Annuler », **Then** l'outil se ferme et l'étude est inchangée.
10. **Given** un élément du navigateur, **When** il double-clique dessus, **Then** l'outil s'ouvre avec ses valeurs ; Entrée ou « OK » les remplace.
11. **Given** une étude complète, **When** il ferme le projet puis le rouvre, **Then** l'étude est identique.
12. **Given** un projet créé avant cette feature, **When** il l'ouvre, **Then** son étude garde sa matière et reçoit les valeurs de départ pour le reste.

---

### User Story 2 - Décrire plusieurs situations (Priority: P2)

L'utilisateur ajoute un cas « Choc latéral » à côté du cas « Poids », avec ses propres efforts et une importance différente.

**Why this priority**: une pièce optimisée pour un seul effort est fragile dans les autres directions. Un seul cas suffit pourtant pour un premier résultat.

**Independent Test**: créer deux cas avec des efforts différents, passer de l'un à l'autre, vérifier l'affichage, l'enregistrement et la disparition de l'avertissement « un seul cas de charge ».

**Acceptance Scenarios**:

1. **Given** une étude avec un seul cas, **When** l'utilisateur regarde la liste de contrôle, **Then** un avertissement non bloquant conseille de penser aux efforts accidentels.
2. **Given** l'étape Étude, **When** il ajoute un cas de charge, **Then** ce cas reçoit un nom, une importance de 1, et devient celui qui est affiché.
3. **Given** deux cas, **When** il passe de l'un à l'autre, **Then** les flèches du cas affiché sont nettes et celles de l'autre estompées, et un nouvel effort s'ajoute au cas affiché.
4. **Given** un cas, **When** il le renomme ou change son importance, **Then** le navigateur l'indique.
5. **Given** deux cas, **When** il en supprime un, **Then** ses efforts partent avec lui, et l'opération s'annule avec Ctrl + Z.
6. **Given** un seul cas, **When** il veut le supprimer, **Then** l'action est grisée avec la raison.
7. **Given** deux cas dont un sans effort, **When** il regarde la liste, **Then** ce cas est nommé comme bloquant.

---

### User Story 3 - Garder ce qui doit rester intact (Priority: P2)

L'utilisateur désigne les perçages et les portées à conserver, voit en vert la matière gardée autour, et règle son épaisseur.

**Why this priority**: une pièce n'est utile que si ses vis passent et si elle s'assemble. Les faces fixées ou chargées étant conservées d'office, l'essentiel est déjà couvert sans action.

**Independent Test**: fixer un perçage et constater qu'il est conservé, conserver tous les perçages en un clic, changer l'épaisseur, puis la grossir jusqu'à dépasser la masse visée et lire l'erreur.

**Acceptance Scenarios**:

1. **Given** une fixation ou un effort, **When** il est créé, **Then** ses faces sont conservées d'office sur 3 mm, et le navigateur l'indique.
2. **Given** l'outil Zone conservée, **When** l'utilisateur choisit des faces et une épaisseur, **Then** la matière gardée apparaît en vert transparent, à cette épaisseur.
3. **Given** une pièce avec des perçages, **When** il clique sur « Conserver tous les perçages », **Then** tous le sont.
4. **Given** une épaisseur de moins de 2 mm, **When** il regarde la liste de contrôle, **Then** un avertissement non bloquant le signale.
5. **Given** des zones conservées plus lourdes que la masse visée, **When** il regarde la liste, **Then** l'erreur est bloquante et donne les deux masses.
6. **Given** une face conservée d'office, **When** la fixation ou l'effort est supprimé, **Then** elle ne l'est plus, sauf si elle avait aussi été choisie comme zone conservée.

---

### User Story 4 - Interdire un espace (Priority: P3)

L'utilisateur réserve le passage d'une vis et de son tournevis, ou l'encombrement d'une pièce voisine, sous forme d'un cylindre ou d'une boîte.

**Why this priority**: beaucoup de pièces s'en passent, car leurs perçages restent toujours vides et le volume de départ peut être dessiné en conséquence.

**Independent Test**: poser un cylindre dans l'axe d'un perçage, une boîte dans un angle, les déplacer à la souris puis au clavier, et provoquer un recouvrement avec une zone conservée.

**Acceptance Scenarios**:

1. **Given** un perçage choisi, **When** l'utilisateur crée une zone interdite en cylindre, **Then** elle apparaît en rouge transparent dans l'axe du perçage, du bord du trou vers l'extérieur, et il peut la mettre de l'autre côté.
2. **Given** l'étape Étude, **When** il crée une boîte, **Then** elle apparaît près de la pièce, avec des poignées.
3. **Given** une zone interdite en cours de modification, **When** il tire une poignée ou saisit une valeur au clavier, **Then** la vue et les champs restent d'accord.
4. **Given** une zone interdite qui recouvre une zone conservée, **When** il regarde la liste de contrôle, **Then** l'erreur est bloquante et nomme les deux zones.
5. **Given** une pièce avec des perçages et aucune zone interdite, **When** l'étude est contrôlée, **Then** rien n'est réclamé pour garder ces perçages vides.

---

### User Story 5 - Comparer plusieurs études (Priority: P3)

L'utilisateur duplique son étude pour essayer une autre matière ou une autre fixation, sans perdre la première.

**Why this priority**: utile pour explorer. En attendant, dupliquer le projet rend le même service.

**Independent Test**: dupliquer une étude, modifier la copie, revenir à la première et vérifier qu'elle est intacte, puis supprimer la copie et annuler.

**Acceptance Scenarios**:

1. **Given** un projet, **When** l'utilisateur crée ou duplique une étude, **Then** elle reçoit un nom unique, devient active, et l'autre est inchangée.
2. **Given** deux études, **When** il choisit l'autre dans le navigateur, **Then** la vue, les panneaux et la liste de contrôle montrent celle-ci.
3. **Given** une étude, **When** il la renomme avec un nom vide ou déjà pris, **Then** le nom est refusé avec la raison.
4. **Given** deux études, **When** il en supprime une, **Then** l'autre devient active, et l'opération s'annule avec Ctrl + Z.
5. **Given** une seule étude, **When** il veut la supprimer, **Then** l'action est grisée avec la raison.

### Edge Cases

- Un appui glissant est posé dans un seul perçage : la pièce peut encore tourner autour de l'axe et glisser le long, la liste de contrôle le signale.
- La même face est choisie dans deux fixations : l'outil refuse et nomme l'autre fixation.
- La même face reçoit plusieurs efforts d'un même cas : ils s'ajoutent.
- Un effort est appliqué sur une face de fixation : un avertissement explique qu'il n'aura presque pas d'effet.
- Les efforts d'un cas s'annulent entre eux : c'est permis, la pièce peut être serrée ou étirée.
- Un effort perpendiculaire est demandé sur plusieurs faces d'orientations différentes : il est refusé avec le conseil de choisir X, Y, Z ou un vecteur, ou de faire un effort par face.
- Un vecteur libre est nul, ou une valeur est nulle ou négative : la saisie est refusée à côté du champ. Le sens se change avec « Inverser ».
- Un outil est validé sans face choisie : « OK » est grisé et dit ce qui manque.
- Une zone conservée est plus épaisse que la pièce à cet endroit : elle s'arrête au bord de la pièce.
- Deux zones conservées se recouvrent : la matière commune n'est comptée qu'une fois.
- Une zone interdite touche une zone conservée sans la recouvrir : ce n'est pas une erreur.
- Une zone interdite est entièrement hors de la pièce : elle est gardée, sans effet, et n'est pas une erreur.
- Les zones interdites ne laissent plus assez de matière pour la masse visée : l'erreur est bloquante.
- La pièce n'a aucun perçage : « Conserver tous les perçages » et le cylindre dans l'axe sont grisés avec la raison.
- L'unité de la pièce est corrigée après coup : fixations, efforts et zones conservées restent sur leurs faces, les zones interdites gardent leur place sur la pièce, et les épaisseurs et les forces ne changent pas.
- Une étude désigne une face que la pièce n'a pas (fichier modifié à la main) : l'élément est signalé comme bloquant, et le reste de l'étude est gardé.
- L'utilisateur annule une modification alors qu'un outil est ouvert : l'outil se ferme sans rien valider, puis l'annulation s'applique.
- L'utilisateur change d'étape ou ferme le projet avec un outil ouvert : la saisie non validée est abandonnée, et l'étude est inchangée.
- Le moteur s'arrête pendant la saisie : l'étude déjà affichée reste visible, et valider un outil est grisé avec la raison.
- Deux onglets sont ouverts : une étude modifiée dans l'un apparaît dans l'autre.

## Requirements *(mandatory)*

### Functional Requirements

**Étape et outils**

- **FR-001** : L'étape Étude DOIT s'ouvrir dès qu'une pièce est importée. Sinon, elle DOIT être grisée avec la raison.
- **FR-002** : Les outils de l'étude DOIVENT être proposés dans le ruban de cette étape, et au clic droit sur une face, un perçage ou un élément de l'étude.
- **FR-003** : Un outil DOIT s'ouvrir dans le panneau de droite avec « OK » et « Annuler ». Entrée DOIT valider, Échap DOIT annuler. L'étude NE DOIT PAS changer avant la validation, mais la vue 3D DOIT montrer l'effet de la saisie en cours.
- **FR-004** : Un outil qui demande des faces DOIT reprendre celles déjà sélectionnées, et permettre d'en ajouter ou d'en retirer dans la vue avec les mêmes gestes que la sélection.
- **FR-005** : Le navigateur DOIT montrer l'étude sous forme d'arbre : matière, fixations, cas de charge et efforts, zones conservées, zones interdites. Chaque élément DOIT pouvoir être montré ou masqué, sélectionné d'un clic, modifié d'un double-clic, et supprimé.
- **FR-006** : Chaque modification de l'étude DOIT être enregistrée automatiquement et pouvoir être annulée et rétablie. Valider un outil DOIT compter pour une seule modification, quel que soit le nombre de poignées tirées et de champs changés.
- **FR-007** : Une action qui ne s'applique pas DOIT être grisée avec une explication, et une saisie refusée DOIT l'être à côté du champ, avec la raison.

**Matière et objectif**

- **FR-008** : Une étude DOIT avoir une matière, choisie dans la bibliothèque, le PLA par défaut. Elle DOIT en garder une copie, comme le prévoit la feature 003.
- **FR-009** : Une étude DOIT avoir une masse visée, en % du volume de départ, de 5 à 90, 30 par défaut. Les zones conservées en font partie.
- **FR-010** : La masse estimée, en grammes, DOIT être affichée à côté de la masse de la pièce pleine, et se mettre à jour pendant la saisie et au changement de matière.

**Fixations**

- **FR-011** : Une fixation DOIT porter sur au moins une face, et être de type « fixe » (par défaut) ou « appui glissant ».
- **FR-012** : Une fixation fixe DOIT bloquer tout mouvement de ses faces. Un appui glissant DOIT être accepté sur toute face, plane ou courbe, et bloquer chacun de ses points seulement perpendiculairement à la surface, dans les deux sens. L'outil DOIT dire ce qui reste libre : glisser le long d'une face plane, tourner autour de l'axe d'un perçage et glisser le long.
- **FR-013** : Une face NE DOIT appartenir qu'à une seule fixation.
- **FR-014** : Une fixation DOIT être dessinée en violet, avec un cadenas. Les deux types DOIVENT se distinguer autrement que par la couleur.

**Efforts et cas de charge**

- **FR-015** : Un effort DOIT avoir au moins une face, une valeur strictement positive et une direction.
- **FR-016** : La valeur DOIT pouvoir être saisie en N ou en kg, avec 1 kg = 9,81 N. Changer d'unité DOIT convertir la valeur affichée sans modifier l'étude.
- **FR-017** : La valeur DOIT être la force totale, répartie sur l'ensemble des faces choisies en proportion de leur aire. L'outil DOIT le dire.
- **FR-018** : La direction DOIT être au choix : perpendiculaire à la face, selon X, Y ou Z, ou un vecteur libre. « Inverser » DOIT retourner le sens. Par défaut, l'effort est perpendiculaire à la face et appuie dessus.
- **FR-019** : Sur un perçage, le premier choix DOIT devenir « Dans l'axe du perçage ». Il DOIT être grisé, avec le conseil de choisir X, Y, Z ou un vecteur, sur une face qui n'est ni plane ni un perçage, et sur des faces ou des perçages qui n'ont pas la même orientation.
- **FR-020** : Un effort DOIT être dessiné par une flèche orange, dans le sens de la force, dont la longueur suit la valeur et qui reste lisible pour le plus petit comme pour le plus grand.
- **FR-021** : Une étude DOIT avoir au moins un cas de charge. Le premier est créé d'office, et le dernier NE DOIT PAS pouvoir être supprimé.
- **FR-022** : Un cas de charge DOIT avoir un nom obligatoire et unique dans l'étude, une importance et des efforts qui agissent ensemble. Il DOIT pouvoir être créé, renommé, dupliqué et supprimé.
- **FR-023** : L'importance DOIT être un nombre de 0,1 à 10, 1 par défaut. C'est le poids du cas dans la recherche de la forme : un cas à 2 compte deux fois plus qu'un cas à 1. Elle NE DOIT changer ni les efforts, ni la vérification de la résistance, et l'écran DOIT le dire.
- **FR-024** : Un seul cas DOIT être affiché à la fois ; les flèches des autres DOIVENT être estompées. Un nouvel effort DOIT rejoindre le cas affiché.
- **FR-025** : L'outil Effort DOIT rappeler : « Pensez aux efforts accidentels : une pièce optimisée pour une seule direction est fragile dans les autres ».

**Zones conservées**

- **FR-026** : Une zone conservée DOIT avoir au moins une face et une épaisseur de matière gardée, 3 mm par défaut.
- **FR-027** : Les faces d'une fixation ou d'un effort DOIVENT être conservées d'office, tant que cette fixation ou cet effort existe. Leur épaisseur DOIT être réglable dans l'outil correspondant.
- **FR-028** : La matière conservée DOIT être visible en vert transparent, à son épaisseur réelle, et NE DOIT PAS dépasser de la pièce.
- **FR-029** : « Conserver tous les perçages » DOIT s'appliquer en un clic, sans dupliquer ceux qui sont déjà conservés.

**Zones interdites**

- **FR-030** : Une zone interdite DOIT être un cylindre dans l'axe d'un perçage, ou une boîte alignée sur X, Y et Z. Ses dimensions et sa position DOIVENT être réglables.
- **FR-031** : À sa création, le cylindre DOIT partir du bord du perçage et aller vers l'extérieur, avec deux fois le diamètre du perçage et une longueur qui sort de la pièce. Une action DOIT le mettre de l'autre côté du perçage.
- **FR-032** : Un perçage DOIT toujours rester vide, sans que l'utilisateur ait à le déclarer. L'outil DOIT le dire.
- **FR-033** : Une zone interdite DOIT être affichée en rouge transparent, et pouvoir être déplacée et redimensionnée avec des poignées dans la vue ou au clavier. Les deux DOIVENT donner le même résultat.

**Plusieurs études**

- **FR-034** : Un projet DOIT pouvoir contenir plusieurs études, chacune avec sa matière, sa masse visée et ses éléments. Une seule est active à la fois, et elle l'est encore à la réouverture du projet.
- **FR-035** : Une étude DOIT pouvoir être créée, dupliquée, renommée et supprimée. Son nom est obligatoire et unique dans le projet. La dernière NE DOIT PAS pouvoir être supprimée.

**Contrôle avant calcul**

- **FR-036** : Une liste de contrôle DOIT être visible en permanence dans l'étape Étude. Elle DOIT dire ce qui est prêt et ce qui manque, et se mettre à jour à chaque modification.
- **FR-037** : Un clic sur une ligne DOIT mener à l'outil ou à l'élément en cause.
- **FR-038** : Ces erreurs DOIVENT bloquer le calcul :
  - aucune fixation
  - un cas de charge sans effort
  - pièce libre de bouger, avec le mouvement encore possible
  - zone interdite qui recouvre une zone conservée, avec leurs noms
  - zones conservées plus lourdes que la masse visée, avec les deux masses
  - zones interdites qui ne laissent pas assez de matière pour la masse visée
  - élément qui désigne une face absente de la pièce
  - effort perpendiculaire à des faces qui n'ont pas la même orientation (fichier modifié à la main, car l'outil le refuse)
- **FR-039** : Ces avertissements DOIVENT être affichés sans bloquer :
  - un seul cas de charge
  - effort appliqué sur une face de fixation
  - zone conservée de moins de 2 mm
- **FR-040** : Tant qu'une erreur bloquante existe, l'étape Calcul DOIT être grisée et dire ce qui la bloque. Aucun calcul NE DOIT être nécessaire pour détecter ces erreurs.
- **FR-041** : Chaque erreur et chaque avertissement DOIT dire ce qui ne va pas et comment le corriger.

**Projet et interface**

- **FR-042** : Fermer puis rouvrir le projet DOIT redonner les mêmes études, au même état. Un projet créé avant cette feature DOIT s'ouvrir avec sa matière et les valeurs de départ pour le reste.
- **FR-043** : Les textes DOIVENT exister en français et en anglais, les nombres suivre la langue choisie, et une saisie accepter la virgule et le point.
- **FR-044** : Les couleurs de zones (vert, rouge, violet, orange) NE DOIVENT servir à rien d'autre, et DOIVENT toujours être doublées d'une icône ou d'un libellé.

### Key Entities

- **Étude** : un nom, une matière, une masse visée, des fixations, des cas de charge, des zones conservées et des zones interdites. Un projet en a au moins une.
- **Fixation** : des faces immobiles, un type (fixe ou appui glissant) et l'épaisseur de matière gardée autour.
- **Cas de charge** : un nom, une importance (son poids face aux autres cas) et des efforts qui agissent en même temps.
- **Effort** : des faces, une force totale en N, une direction et un sens, et l'épaisseur de matière gardée autour.
- **Zone conservée** : des faces et une épaisseur de matière toujours gardée. Elle est choisie par l'utilisateur, ou vient d'une fixation ou d'un effort.
- **Zone interdite** : un cylindre attaché à un perçage ou une boîte, avec ses dimensions et sa position.
- **Contrôle** : une règle de bon sens, son résultat (prêt, avertissement, erreur bloquante) et l'élément ou l'outil concerné. Il se déduit de l'étude et n'est pas enregistré.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** : Un utilisateur qui connaît sa pièce définit une étude simple (2 fixations, 1 effort) en moins de 2 minutes.
- **SC-002** : 10 kg et 98,1 N donnent exactement la même étude.
- **SC-003** : Fermer et rouvrir le projet restitue l'étude à l'identique, avec tous les types d'éléments.
- **SC-004** : Sur un jeu d'études volontairement fausses, au moins une par erreur bloquante, 100 % sont bloquées avant tout calcul, avec la bonne explication. Aucune étude correcte du jeu n'est bloquée.
- **SC-005** : La liste de contrôle est à jour moins de 1 s après une modification, sur une pièce de moins de 500 faces.
- **SC-006** : La masse estimée suit la saisie sans retard perceptible (moins de 100 ms).
- **SC-007** : La masse des zones conservées est connue à moins de 5 % près sur les pièces de test.
- **SC-008** : La vue reste fluide (au moins 30 images par seconde) avec 20 éléments affichés, et pendant qu'on tire une poignée.
- **SC-009** : Chaque ligne de la liste de contrôle mène en un clic à l'endroit où corriger.
- **SC-010** : 50 modifications de tous types s'annulent puis se rétablissent, et l'étude est identique à la fin.

## Assumptions

- L'étape Calcul n'existe pas encore : cette feature décide si elle peut s'ouvrir, la feature 005 la réalise. Une étude prête l'annonce dans la liste de contrôle, et l'étape dit qu'elle arrive avec une prochaine version.
- L'unité N ou kg est une préférence d'affichage, mémorisée. L'étude ne garde que des newtons.
- Dans l'outil, « kg » désigne le poids d'une masse posée sur la pièce, comme on le dit couramment.
- La masse visée est une part du volume de départ entier, zones interdites comprises.
- Les fixations sont communes à tous les cas de charge d'une étude.
- Les directions X, Y et Z sont celles du fichier STEP, comme dans la vue 3D.
- Une même face peut être à la fois fixée, chargée et conservée. L'épaisseur la plus grande l'emporte.
- Supprimer un élément, un cas ou une étude s'annule avec Ctrl + Z, donc sans confirmation.
- Changer d'étude active ou de cas affiché, montrer ou masquer un élément ne sont pas des modifications de l'étude : ils ne s'annulent pas.
- Les éléments de l'étude ne sont dessinés que dans l'étape Étude, et n'apparaissent pas dans la vignette du projet.
- Le choix de la matière quitte l'étape Modèle pour l'étape Étude, comme annoncé par la feature 003.
- Fixations et efforts sont numérotés d'office ; seuls les cas de charge et les études ont un nom choisi.
- Les features 001 à 003 fournissent la sélection des faces, les perçages avec leur axe, les faces semblables et tangentes, l'enregistrement, l'annulation et la bibliothèque de matières.

## Hors périmètre

- Couples, pressions, poids propre, vibrations
- Contraintes d'impression : sens, épaisseur minimale, symétrie (feature 009)
- Tout calcul de déformation ou de forme (features 005 et 006)
- Zones interdites d'une autre forme, ou importées d'un fichier
- Étude gardée quand on remplace la pièce du projet (feature 011)
