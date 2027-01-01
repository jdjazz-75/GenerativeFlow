# Feature Specification: Moteur de calcul et analyse statique

**Feature Branch**: `005-analyse-statique`

**Created**: 2027-01-01

**Status**: Draft

**Input**: `features/005-analyse-statique/features.md`, avec le contexte commun `features/000-general/features.md`

## Résumé

L'application sait calculer comment la pièce **pleine** se déforme et où elle travaille, sous chaque cas de charge de l'étude. Avant de montrer le moindre résultat, le calcul est comparé à des cas dont on connaît la réponse, et l'utilisateur peut refaire cette vérification quand il veut.

Dans ce document, une **analyse** est un calcul terminé : ses résultats, la finesse choisie et l'étude telle qu'elle était au lancement. La **pièce pleine** est le volume de départ entier, avant toute optimisation. Un **voxel** est un petit cube de calcul, et la **qualité** fixe leur nombre. Un **cas de référence** est un problème simple dont la théorie donne la réponse. La **vérification** est le passage de tous les cas de référence.

## Clarifications

### Session 2027-01-01

- Q: Quelle contrainte afficher sur la pièce ? → A: Les deux, au choix : la contrainte équivalente de von Mises, toujours positive, et la traction ou compression la plus forte, avec son signe. Avec le déplacement, cela fait trois cartes.
- Q: Que montre la contrainte maximale quand un pic se forme au bord d'une fixation ou d'un effort ? → A: Le maximum hors d'une bande de 2 voxels autour des fixations et des efforts. L'échelle de couleurs suit la même règle. Le pic écarté reste écrit à côté, avec la mention « peu fiable ». Les angles vifs ne sont pas écartés.
- Q: Quel choix de finesse dès cette feature ? → A: Les quatre qualités de la feature 006, avec la taille de voxel en mm. L'avertissement de paroi mince propose en un clic la première qualité qui convient.
- Q: Quand se fait la vérification montrée dans « À propos » ? → A: Sur le PC de l'utilisateur, avec un bouton. Tant qu'elle n'a pas été faite, ou après un changement du calcul, la page dit « pas encore vérifié ».

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Savoir si le calcul est juste (Priority: P1)

L'utilisateur ouvre « À propos », lance la vérification du calcul et lit, pour chaque cas de référence, la valeur attendue, la valeur calculée et l'écart.

**Why this priority**: toute la suite du projet repose sur ce calcul. Une optimisation bâtie sur un calcul faux donne une forme fausse, et cela ne se voit pas à l'œil.

**Independent Test**: lancer la vérification sans aucun projet ouvert, et constater que la poutre, la barre et la plaque percée sont dans leurs tolérances, avec la date du jour.

**Acceptance Scenarios**:

1. **Given** une poutre encastrée chargée à son bout, **When** elle est calculée, **Then** sa flèche est à moins de 5 % de la théorie.
2. **Given** une barre tirée par un bout, **When** elle est calculée, **Then** son allongement est à moins de 2 % de la théorie.
3. **Given** une plaque percée tirée de part et d'autre, **When** elle est calculée, **Then** la contrainte au bord du trou est à moins de 5 % de la théorie.
4. **Given** un cas de référence quelconque, **When** il est calculé, **Then** la somme des réactions égale la somme des efforts à 0,1 % près.
5. **Given** une pièce calculée, **When** l'effort est doublé, **Then** le déplacement et la contrainte doublent.
6. **Given** une pièce calculée, **When** elle est tournée d'un quart de tour avec ses fixations et ses efforts, **Then** le résultat est le même.
7. **Given** le panneau « À propos », **When** l'utilisateur l'ouvre, **Then** il lit la date et le résultat de la dernière vérification, ou qu'aucune n'a encore été faite sur ce PC.
8. **Given** le panneau « À propos », **When** il lance la vérification, **Then** il en voit la progression, peut l'annuler, et lit à la fin l'écart de chaque cas et sa tolérance.
9. **Given** un cas hors tolérance, **When** la vérification se termine, **Then** elle est annoncée comme un échec, et le cas est nommé.

---

### User Story 2 - Voir comment la pièce se déforme et où elle travaille (Priority: P2)

L'utilisateur ouvre l'étape Calcul, clique sur « Analyser la pièce pleine », et voit quelques secondes plus tard sa pièce colorée selon le déplacement, la contrainte, ou la traction et la compression, avec les valeurs maximales.

**Why this priority**: c'est le premier résultat utile pour lui. Il montre si l'étude est bien posée avant de passer à l'optimisation.

**Independent Test**: analyser une équerre fixée par deux perçages et chargée à 10 kg. Vérifier les valeurs, la carte de couleurs et l'emplacement du maximum. Passer d'un cas de charge à l'autre, changer un effort pour voir l'analyse périmée, fermer et rouvrir le projet.

**Acceptance Scenarios**:

1. **Given** une étude prête, **When** l'utilisateur ouvre l'étape Calcul, **Then** il y trouve « Analyser la pièce pleine ».
2. **Given** une étude avec une erreur bloquante, **When** il regarde l'étape Calcul, **Then** elle est grisée avec la raison.
3. **Given** une analyse lancée, **When** elle calcule, **Then** il voit sa progression et peut tourner autour de la pièce, la couper et modifier son étude.
4. **Given** une analyse en cours, **When** il clique sur « Annuler », **Then** elle s'arrête et l'analyse précédente, s'il y en avait une, reste affichée.
5. **Given** une analyse terminée, **When** il regarde l'étape Calcul, **Then** il lit, pour le cas affiché, le déplacement maximal en mm, la contrainte maximale en MPa et la masse de la pièce pleine en g, et le point le plus sollicité est marqué sur la pièce.
6. **Given** une analyse terminée, **When** il passe de la contrainte au déplacement, puis à « traction et compression », **Then** les couleurs et la légende graduée changent ensemble. Sur cette dernière carte, une poutre qui plie est étirée d'un côté et comprimée de l'autre.
7. **Given** une étude à deux cas de charge, **When** il choisit l'autre cas, **Then** les valeurs et les couleurs sont celles de ce cas, sans nouveau calcul.
8. **Given** un pic de contrainte au bord d'une fixation, **When** il lit la contrainte maximale, **Then** c'est celle du reste de la pièce. Le pic écarté est écrit à côté, avec la mention « peu fiable ».
9. **Given** une analyse terminée, **When** il change un effort, **Then** elle est marquée « périmée » et reste consultable. **When** il annule ce changement, **Then** elle ne l'est plus.
10. **Given** une analyse enregistrée, **When** il ferme le projet et le rouvre, **Then** il la retrouve sans recalculer.
11. **Given** un calcul qui n'aboutit pas, **When** il se termine, **Then** c'est un échec annoncé, avec la cause probable et quoi faire, et aucune valeur n'en est affichée.
12. **Given** une équerre analysée, **When** il double l'effort et relance, **Then** le déplacement maximal double.

---

### User Story 3 - Lire la valeur à un endroit précis (Priority: P3)

L'utilisateur clique un point de la pièce et lit le déplacement, la contrainte et la traction ou compression à cet endroit.

**Why this priority**: la carte de couleurs montre déjà où regarder. La sonde précise un endroit qui l'intéresse, par exemple un congé ou une paroi.

**Independent Test**: sur une poutre analysée, sonder la face du haut près de l'encastrement, au milieu et au bout, et constater que la contrainte baisse et que le déplacement augmente.

**Acceptance Scenarios**:

1. **Given** une analyse affichée et la sonde active, **When** l'utilisateur clique un point de la pièce, **Then** une étiquette y donne le déplacement, la contrainte, et la traction ou compression avec son sens en toutes lettres.
2. **Given** un point sondé, **When** il change de cas de charge, **Then** l'étiquette donne les valeurs de ce cas au même point.
3. **Given** un point sondé au bord d'une fixation, **When** il lit la contrainte, **Then** elle est signalée comme peu fiable.
4. **Given** un point sondé, **When** il fait Échap, **Then** l'étiquette disparaît.
5. **Given** un plan de coupe actif, **When** il clique du côté masqué, **Then** rien n'y est sondé.

---

### User Story 4 - Voir le mouvement de la pièce (Priority: P3)

L'utilisateur affiche la pièce déformée, amplifiée pour être visible, règle le facteur et l'anime.

**Why this priority**: voir la pièce plier dans le mauvais sens révèle aussitôt un effort mal orienté ou une fixation oubliée. Les couleurs seules ne le montrent pas.

**Independent Test**: analyser une équerre pleine, afficher la déformée et constater qu'elle plie dans le sens de l'effort. Changer le facteur, l'animer, puis revenir à la forme d'origine.

**Acceptance Scenarios**:

1. **Given** une analyse affichée, **When** l'utilisateur affiche la déformée, **Then** la pièce est dessinée déformée avec un facteur choisi d'office pour qu'on la voie, et ce facteur est écrit à l'écran.
2. **Given** la déformée affichée, **When** il change le facteur, **Then** la forme suit pendant le réglage. Un facteur de 1 montre la déformation réelle.
3. **Given** la déformée affichée, **When** il lance l'animation, **Then** la pièce va et vient entre sa forme d'origine et sa forme déformée, jusqu'à ce qu'il l'arrête.
4. **Given** la déformée affichée, **When** il passe à une autre étape, **Then** la pièce y est à sa forme d'origine.

---

### User Story 5 - Savoir si le calcul est assez fin (Priority: P3)

L'utilisateur choisit la qualité du calcul, voit la taille des voxels, et il est averti si une paroi de sa pièce est trop mince pour être bien calculée.

**Why this priority**: la qualité par défaut suffit à la plupart des pièces. Sans avertissement, une paroi mince donnerait pourtant un chiffre faux sans que rien ne le montre.

**Independent Test**: prendre une grande plaque avec une nervure mince, constater l'avertissement en qualité grossière et sa disparition dans la qualité proposée.

**Acceptance Scenarios**:

1. **Given** l'étape Calcul, **When** l'utilisateur choisit une qualité, **Then** il lit la taille de voxel qu'elle donne sur sa pièce.
2. **Given** une paroi de moins de 2 voxels dans la qualité choisie, **When** il regarde l'étape Calcul, **Then** un avertissement non bloquant le dit et propose une qualité plus fine qui convient.
3. **Given** cet avertissement, **When** il clique sur la qualité proposée, **Then** elle est choisie et l'avertissement disparaît.
4. **Given** une paroi trop mince même pour la qualité la plus fine, **When** il regarde l'avertissement, **Then** il dit qu'aucune qualité ne suffit et que le résultat à cet endroit sera approximatif.
5. **Given** une zone conservée de moins de 2 voxels d'épaisseur, **When** il regarde l'étape Calcul, **Then** elle est nommée dans l'avertissement.

### Edge Cases

- L'étude est modifiée pendant le calcul : il continue sur l'étude telle qu'elle était au lancement, et l'analyse obtenue est aussitôt marquée « périmée » si le changement compte.
- Un calcul est déjà en cours : en lancer un autre est grisé avec la raison.
- L'utilisateur ferme le projet, en ouvre un autre ou change de pièce pendant un calcul : l'application demande confirmation, puis annule le calcul.
- L'onglet est fermé puis rouvert pendant un calcul : le calcul a continué, et sa progression est affichée.
- Le moteur s'arrête pendant un calcul : c'est un échec annoncé, l'étude est intacte et l'analyse peut être relancée.
- Une erreur bloquante apparaît dans une étude déjà analysée : l'étape Calcul se grise, et l'analyse est retrouvée une fois l'erreur corrigée.
- Une paroi est si mince qu'aucun voxel ne la représente : si cela coupe la pièce entre une fixation et un effort, c'est un échec avec le conseil de choisir une qualité plus fine.
- Une petite face fixée ou chargée est plus petite qu'un voxel : elle reste prise en compte, avec sa force totale.
- Un perçage est plus petit qu'un voxel : sa fixation tient quand même la pièce.
- Le déplacement calculé est grand par rapport à la pièce : un avertissement dit que la matière ou les efforts sortent de ce que ce calcul sait prédire.
- Les efforts d'un cas s'équilibrent entre eux, par exemple une pièce serrée : les réactions sont presque nulles, et ce n'est pas un échec.
- Une pièce très plate ou très allongée : le nombre de voxels visé reste celui de la qualité, à la matière près.
- La mémoire du PC ne suffit pas pour la qualité choisie : elle est refusée avant le lancement, avec l'explication.
- L'unité de la pièce est corrigée, ou la pièce est remplacée : l'analyse ne lui correspond plus et elle est retirée.
- Une étude est dupliquée : la copie n'a pas encore d'analyse. Une étude est supprimée puis l'action annulée : son analyse est retrouvée.
- Le dossier d'une analyse est abîmé ou effacé à la main : le projet s'ouvre quand même, sans analyse.
- Un projet créé avant cette feature est ouvert : il s'ouvre sans analyse.
- Toutes les valeurs d'un champ sont égales ou nulles : la légende reste lisible.

## Requirements *(mandatory)*

### Functional Requirements

**Justesse du calcul**

- **FR-001** : Le calcul DOIT être accompagné de cas de référence dont la théorie donne la réponse : au moins une poutre encastrée (flèche), une barre en traction (allongement) et une plaque percée (contrainte au bord du trou).
- **FR-002** : La flèche de la poutre DOIT être à moins de 5 % de la théorie, l'allongement de la barre à moins de 2 %, et la contrainte au bord du trou à moins de 5 % quand le trou fait au moins 12 voxels de diamètre.
- **FR-003** : La contrainte donnée à la surface d'une poutre en flexion, loin de ses extrémités, DOIT être à moins de 5 % de la théorie dès 4 voxels d'épaisseur.
- **FR-004** : Pour chaque cas de charge, la somme des réactions DOIT égaler la somme des efforts à 0,1 % près. Chaque analyse DOIT le contrôler avant d'être présentée comme réussie.
- **FR-005** : Multiplier les efforts par un nombre DOIT multiplier les déplacements et les contraintes par ce nombre. Tourner la pièce d'un quart de tour NE DOIT PAS changer le résultat.
- **FR-006** : Un calcul qui ne converge pas, ou dont l'équilibre n'est pas vérifié, DOIT être annoncé comme un échec. Aucune de ses valeurs NE DOIT être affichée ni enregistrée.
- **FR-007** : Un échec DOIT donner sa cause probable et quoi faire : pièce mal fixée, matière trop fine pour la qualité choisie, mémoire insuffisante.

**Vérification dans l'application**

- **FR-008** : Le panneau « À propos » DOIT indiquer la date et le résultat de la dernière vérification faite sur ce PC, ou que le calcul n'y est pas encore vérifié. Une nouvelle version du calcul DOIT rendre la vérification précédente caduque : le panneau DOIT alors dire qu'elle est à refaire.
- **FR-009** : L'utilisateur DOIT pouvoir lancer la vérification d'un bouton dans ce panneau, même sans projet ouvert, en suivre la progression et l'annuler.
- **FR-010** : Le résultat DOIT donner, pour chaque cas, la valeur attendue, la valeur calculée, l'écart et la tolérance. Un seul cas hors tolérance DOIT en faire un échec.

**Lancer une analyse**

- **FR-011** : L'étape Calcul DOIT proposer « Analyser la pièce pleine ». Le lancement NE DOIT être possible que si la liste de contrôle de l'étude n'a aucune erreur bloquante ; sinon l'étape DOIT être grisée avec la raison.
- **FR-012** : L'analyse DOIT porter sur la pièce pleine, avec la matière, les fixations et tous les cas de charge de l'étude active. Une fixation fixe DOIT immobiliser ses faces ; un appui glissant NE DOIT les bloquer que perpendiculairement à la surface. La force d'un effort DOIT être répartie sur ses faces en proportion de leur aire.
- **FR-013** : La progression DOIT être visible dans toute l'application, et l'annulation possible à tout moment. Une annulation NE DOIT rien changer à l'analyse précédente.
- **FR-014** : Pendant le calcul, l'utilisateur DOIT pouvoir naviguer dans la vue 3D et modifier son étude. Un seul calcul à la fois est possible.
- **FR-015** : Fermer l'onglet NE DOIT PAS arrêter le calcul, et le rouvrir DOIT en retrouver la progression. Une action qui ferait perdre un calcul en cours DOIT demander confirmation.
- **FR-016** : L'application DOIT mesurer la vitesse de calcul de ce PC et la garder, pour que la feature 006 puisse annoncer des durées. Aucune durée qui ne vient pas d'une mesure NE DOIT être affichée.

**Résultats**

- **FR-017** : Pour chaque cas de charge, les résultats DOIVENT donner le déplacement maximal (mm), la contrainte maximale (MPa) et son emplacement, marqué sur la pièce. La masse de la pièce pleine (g) DOIT être affichée avec eux.
- **FR-018** : Trois champs DOIVENT être proposés, tous donnés à la surface de la pièce :
  - le **déplacement** (mm)
  - la **contrainte**, équivalente de von Mises, toujours positive (MPa) ; c'est la contrainte maximale annoncée
  - la **traction ou compression** la plus forte en chaque point, positive si la matière est étirée, négative si elle est comprimée (MPa), avec le maximum de chaque sens

  L'écran DOIT dire en une phrase ce que chacun représente.
- **FR-019** : Les maximums de contrainte annoncés et l'échelle de couleurs DOIVENT ignorer une bande de 2 voxels autour des faces fixées ou chargées, où le calcul n'est pas fiable. Si la contrainte y est plus forte, ce pic écarté DOIT rester écrit à côté, avec la mention « peu fiable » et l'explication. Un pic dans un angle vif NE DOIT PAS être écarté. Si toute la pièce est dans cette bande, le maximum DOIT être donné avec la mention « peu fiable ».
- **FR-020** : La pièce DOIT être colorée selon l'un des trois champs, au choix, avec une légende graduée qui donne le champ, l'unité et les valeurs. Une valeur au-delà de l'échelle DOIT être signalée comme telle dans la légende.
- **FR-021** : L'échelle de couleurs DOIT rester lisible pour un daltonien, et NE DOIT PAS se confondre avec les couleurs de zones. Celle de la traction et de la compression DOIT être centrée sur zéro, avec les deux sens écrits en toutes lettres dans la légende.
- **FR-022** : L'utilisateur DOIT pouvoir passer d'un cas de charge à l'autre sans nouveau calcul. Le cas affiché DOIT être le même que dans l'étape Étude.
- **FR-023** : Le plan de coupe et la navigation DOIVENT fonctionner sur la pièce colorée.
- **FR-024** : Un déplacement maximal supérieur à 10 % de la plus grande dimension de la pièce DOIT être accompagné d'un avertissement : le calcul suppose de petites déformations.

**Sonde**

- **FR-025** : Cliquer un point de la pièce avec la sonde DOIT donner les trois champs à cet endroit, pour le cas affiché. Le point DOIT rester marqué et suivre le cas et la déformée, jusqu'à un autre clic ou Échap.
- **FR-026** : Un point situé dans la bande de 2 voxels autour d'une fixation ou d'un effort DOIT être signalé comme peu fiable.

**Déformée**

- **FR-027** : La pièce DOIT pouvoir être montrée déformée, avec un facteur d'amplification réglable et toujours écrit à l'écran. Le facteur de départ DOIT rendre la déformation visible quelle que soit la pièce. Un facteur de 1 DOIT montrer la déformation réelle.
- **FR-028** : L'animation de la déformée DOIT être facultative, arrêtée par défaut, et s'arrêter quand on quitte l'étape.

**Finesse**

- **FR-029** : La taille des voxels DOIT découler du nombre de voxels visé et des dimensions de la pièce. Elle DOIT être affichée en mm.
- **FR-030** : L'utilisateur DOIT pouvoir choisir entre plusieurs qualités : Aperçu (environ 25 000 voxels), Standard (environ 100 000, par défaut), Fin (environ 250 000) et Très fin (environ 1 000 000). Le choix DOIT être gardé avec le projet.
- **FR-031** : Si une paroi de la pièce ou une zone conservée fait moins de 2 voxels d'épaisseur, un avertissement non bloquant DOIT le dire et proposer, en un clic, la première qualité qui convient. Si aucune ne convient, il DOIT le dire.
- **FR-032** : Une qualité qui dépasserait la mémoire disponible DOIT être grisée avec l'explication.

**Analyse enregistrée**

- **FR-033** : Une analyse terminée DOIT être enregistrée dans le projet et retrouvée à la réouverture. Chaque étude garde sa dernière analyse, qu'une nouvelle remplace.
- **FR-034** : Une analyse DOIT être marquée « périmée » dès que l'étude change sur un point qui compte pour elle : matière, fixations, efforts, cas de charge. Elle DOIT rester consultable, et redevenir à jour si l'étude revient à l'identique.
- **FR-035** : Un changement sans effet sur ce calcul (nom, masse visée, importance d'un cas, zones conservées et interdites) NE DOIT PAS la périmer.

**Interface**

- **FR-036** : Les textes DOIVENT exister en français et en anglais, et les nombres suivre la langue choisie. Une valeur DOIT être affichée avec trois chiffres significatifs, sans zéro trompeur.
- **FR-037** : Les résultats NE DOIVENT être dessinés que dans l'étape Calcul. Les étapes Modèle et Étude gardent leur apparence.

### Key Entities

- **Analyse** : l'étude analysée, la qualité, la taille de voxel, la date, et les résultats de chaque cas de charge. Une étude en a au plus une.
- **Résultat d'un cas** : les trois champs en tout point de la surface, leurs maximums hors de la zone peu fiable, l'emplacement de la contrainte maximale, le pic écarté et l'écart d'équilibre.
- **Zone peu fiable** : la bande de 2 voxels autour des faces fixées ou chargées.
- **Qualité** : un nombre de voxels visé. Elle donne une taille de voxel propre à chaque pièce.
- **Avertissement de finesse** : une paroi ou une zone trop mince, et la qualité qui conviendrait.
- **Cas de référence** : un problème simple, sa valeur théorique et la tolérance acceptée.
- **Vérification** : une date, la version du calcul, et pour chaque cas de référence la valeur obtenue et l'écart.
- **Vitesse du PC** : une durée mesurée, rapportée à la taille du calcul.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** : Poutre encastrée : flèche à moins de 5 % de la théorie.
- **SC-002** : Barre en traction : allongement à moins de 2 % de la théorie.
- **SC-003** : Plaque percée : contrainte au bord du trou à moins de 5 % de la théorie.
- **SC-004** : Somme des réactions égale à la somme des efforts, à 0,1 % près, sur tous les cas de référence et toutes les pièces de test.
- **SC-005** : Doubler l'effort double le déplacement, à 0,1 % près.
- **SC-006** : Une pièce de 100 000 voxels avec deux cas de charge est analysée en moins de 30 s, du clic à l'affichage.
- **SC-007** : Pendant un calcul, la vue 3D reste à 30 images par seconde au moins, et l'application répond aussi vite qu'au repos à l'œil.
- **SC-008** : Une annulation est effective en moins de 2 s.
- **SC-009** : Sur un jeu de calculs voués à l'échec (pièce coupée en deux par une qualité trop grossière, calcul arrêté avant convergence), 100 % sont annoncés comme des échecs, avec la bonne cause.
- **SC-010** : Passer d'un cas à l'autre, ou d'un champ à l'autre, prend moins de 0,5 s sur une pièce de 500 faces.
- **SC-011** : Fermer et rouvrir le projet restitue l'analyse à l'identique, sans recalcul.
- **SC-012** : La vérification complète dure moins de 2 minutes.

## Assumptions

- Le calcul est linéaire et statique : petites déformations, matière pleine et identique dans toutes les directions.
- La pièce pleine ne tient pas compte des zones interdites : elles n'enlèvent de la matière qu'à l'optimisation.
- Les zones conservées non plus ne changent rien à ce calcul, mais leur épaisseur est comparée à la taille des voxels, car la même qualité servira à l'optimisation.
- Toutes les erreurs bloquantes de l'étude bloquent l'analyse, même celles qui ne concernent que l'optimisation : une seule règle est plus simple à comprendre.
- Les résultats s'affichent dans l'étape Calcul. L'étape Résultat attend la forme optimisée.
- La tolérance de 5 % sur la plaque percée vient d'un essai : 3,6 % d'écart au plus à partir de 12 voxels sur le diamètre, quelle que soit l'orientation. Avec 8 voxels, la contrainte est sous-estimée de 10 %.
- La flèche d'une poutre très inclinée par rapport à la grille est sous-estimée de 7 % avec 4 voxels dans l'épaisseur, et de moins de 4 % à partir de 6. La contrainte reste juste dans les deux cas.
- Une analyse n'est pas une modification de l'étude : elle ne s'annule pas avec Ctrl + Z.
- La conversion des kilogrammes et la masse de la pièce pleine viennent des features 003 et 004.
- Les features 001 à 004 fournissent le calcul en tâche de fond avec progression et annulation, l'enregistrement des projets, l'étude et sa liste de contrôle.

## Hors périmètre

- Optimisation de forme, et durée estimée avant le calcul (feature 006)
- Coefficient de sécurité et comparaison à la résistance de la matière (feature 008)
- Matière différente selon la direction d'impression (feature 009)
- Grandes déformations, contacts, flambage, vibrations, poids propre
- Export des résultats ou rapport de calcul
