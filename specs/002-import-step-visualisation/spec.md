# Feature Specification: Import STEP et visualisation

**Feature Branch**: `002-import-step-visualisation`

**Created**: 2026-12-29

**Status**: Draft

**Input**: `features/002-import-step-visualisation/features.md`, avec le contexte commun `features/000-general/features.md`

## Résumé

L'utilisateur ouvre dans GenerativeFlow un volume dessiné dans Fusion et le voit en 3D, fidèle à l'original. Il peut ensuite désigner chaque face et chaque perçage. Cette feature ne modifie pas la pièce et ne calcule rien. Elle fournit la pièce affichée et les faces désignables dont toutes les suivantes ont besoin : fixations, efforts, zones conservées, perçages exacts à l'export.

Dans ce document, la **pièce** est le solide importé, une **face** est une surface du modèle d'origine (et non un triangle d'affichage), et un **perçage** est la paroi cylindrique d'un trou rond, d'un seul diamètre, reconnue comme un seul élément même si elle est découpée en plusieurs faces. Le trou peut être traversant ou borgne.

## Clarifications

### Session 2026-12-29

- Q: Que sélectionne un clic sur la paroi d'un trou fraisé ou lamé ? → A: Le cylindre cliqué seul. La fraisure et le fond sont des faces à part ; un trou lamé compte pour deux perçages alignés.
- Q: Que peut faire l'utilisateur quand la taille de la pièce est douteuse (moins de 1 mm ou plus de 1000 mm) ? → A: La pièce s'affiche avec un avertissement. Il garde la taille lue, ou corrige l'unité (mm, cm, m, pouce) sans réexporter.
- Q: Comment choisir le solide à importer quand le fichier en contient plusieurs ? → A: Tous sont montrés dans la vue 3D, avec une liste (nom, dimensions, volume) dans le panneau de droite. Survol et clic se répondent entre les deux ; OK importe, Annuler renonce.
- Q: Quel aspect a la matière tranchée par le plan de coupe ? → A: Pleine, d'une couleur unie, comme dans Fusion.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Importer une pièce et la voir (Priority: P1)

L'utilisateur exporte son volume de départ de Fusion en STEP, l'importe par un bouton ou en le déposant dans la vue 3D, suit la progression, puis voit la pièce cadrée, avec ses dimensions et son volume. Si le fichier ne convient pas, il sait pourquoi et quoi faire.

**Why this priority**: sans pièce importée, aucune autre feature n'a de matière. Voir la bonne pièce, à la bonne taille, est aussi le premier contrôle avant un calcul.

**Independent Test**: importer une pièce connue, comparer ses dimensions et son volume à ceux de Fusion, la manipuler dans les trois modes d'affichage. Importer ensuite un STL, un fichier corrompu et un fichier à deux solides.

**Acceptance Scenarios**:

1. **Given** l'étape Modèle, **When** l'utilisateur clique sur « Importer un STEP » et choisit un fichier `.step` ou `.stp` d'un seul solide fermé, **Then** une progression s'affiche, puis la pièce apparaît, entièrement cadrée, ombrée et avec ses arêtes.
2. **Given** l'étape Modèle, **When** il dépose ce fichier dans la vue 3D, **Then** le résultat est identique.
3. **Given** une pièce importée, **When** il regarde ses informations, **Then** il lit le nom du fichier, les dimensions X × Y × Z en mm, le volume en cm³, le nombre de faces et le nombre de perçages.
4. **Given** une pièce importée, **When** il change de mode d'affichage, **Then** elle passe en ombré avec arêtes, en ombré ou en transparent, sans que la vue bouge.
5. **Given** un fichier dessiné en pouces, **When** il l'importe, **Then** les dimensions affichées sont en mm et correspondent à la taille réelle.
6. **Given** un import en cours, **When** il l'annule, **Then** l'import s'arrête et l'application revient à l'état précédent, sans message d'erreur.
7. **Given** un fichier de plusieurs solides, **When** il l'importe, **Then** tous les solides s'affichent dans la vue 3D, avec leur liste dans le panneau de droite ; survoler ou cliquer un solide le met en évidence des deux côtés, et OK n'importe que celui-là.
8. **Given** un fichier sans solide fermé, **When** il l'importe, **Then** l'import est refusé et le message explique que la pièce est ouverte et comment la corriger dans Fusion.
9. **Given** un fichier STL, OBJ ou 3MF, **When** il le choisit ou le dépose, **Then** il est refusé avec le conseil d'exporter en STEP depuis Fusion.
10. **Given** un fichier corrompu, ou un texte renommé en `.step`, **When** il l'importe, **Then** un message clair s'affiche, et il peut aussitôt importer un autre fichier.
11. **Given** une pièce dont la plus grande dimension est inférieure à 1 mm ou supérieure à 1000 mm, **When** il l'importe, **Then** la pièce s'affiche avec un avertissement qui signale une erreur d'unité probable, rappelle les dimensions lues et propose de garder cette taille ou de choisir une autre unité (mm, cm, m, pouce).
12. **Given** une pièce déjà importée, **When** un nouvel import échoue ou est annulé, **Then** la pièce précédente reste affichée, intacte.
13. **Given** l'avertissement d'unité, **When** il choisit une autre unité, **Then** la pièce est mise à la bonne taille, recadrée, et ses dimensions, son volume et ses diamètres de perçage sont recalculés.

---

### User Story 2 - Désigner des faces et des perçages (Priority: P2)

L'utilisateur survole la pièce, clique sur une face ou un perçage, en ajoute d'autres, et lit ce qu'il a choisi. Il retrouve aussi tous les perçages dans le navigateur, rangés par diamètre.

**Why this priority**: c'est la base des fixations, des efforts et des zones conservées. Sans elle, la pièce se regarde mais ne s'utilise pas.

**Independent Test**: sur une pièce avec des perçages de deux diamètres, sélectionner un plat, puis un perçage, en ajouter un second, vérifier les propriétés, puis refaire les mêmes choix depuis le navigateur.

**Acceptance Scenarios**:

1. **Given** une pièce importée, **When** l'utilisateur survole une face, **Then** elle passe en surbrillance, distincte de la couleur de sélection.
2. **Given** une pièce importée, **When** il clique sur une face, **Then** elle devient la seule face sélectionnée, et les propriétés indiquent son type (plan, cylindre, autre) et son aire.
3. **Given** une sélection, **When** il fait Ctrl + clic sur une autre face, **Then** elle s'ajoute ; un second Ctrl + clic la retire.
4. **Given** une sélection, **When** il appuie sur Échap ou clique dans le vide, **Then** la sélection est vidée.
5. **Given** un perçage dont le cylindre est découpé en deux demi-faces, **When** il le survole ou clique dessus, **Then** le perçage entier est mis en surbrillance ou sélectionné, et les propriétés indiquent son diamètre.
6. **Given** une pièce avec des perçages, **When** il ouvre le navigateur, **Then** les perçages y sont listés, groupés par diamètre, avec leur nombre.
7. **Given** la liste des perçages, **When** il clique sur un perçage ou sur un groupe, **Then** la sélection de la vue 3D correspond ; de même, un perçage sélectionné dans la vue est repéré dans la liste.
8. **Given** plusieurs faces sélectionnées, **When** il regarde les propriétés, **Then** il lit leur nombre et leur aire totale.
9. **Given** une pièce importée, **When** il tourne, déplace ou zoome la vue, **Then** la sélection ne change pas.

---

### User Story 3 - Regarder à l'intérieur avec un plan de coupe (Priority: P3)

L'utilisateur coupe la vue par un plan X, Y ou Z et le déplace pour voir l'intérieur : fond d'un perçage borgne, épaisseur d'une paroi, cavité.

**Why this priority**: utile pour vérifier une pièce ou atteindre une face cachée, mais le parcours fonctionne sans. Le plan servira davantage sur les formes optimisées.

**Independent Test**: sur une pièce avec un perçage borgne, activer la coupe, choisir chaque axe, déplacer le plan jusqu'à voir le fond du perçage, sélectionner ce fond, puis désactiver la coupe.

**Acceptance Scenarios**:

1. **Given** une pièce importée, **When** l'utilisateur active le plan de coupe et choisit X, Y ou Z, **Then** la partie située d'un côté du plan est masquée, l'intérieur est visible, et la matière tranchée apparaît pleine, d'une couleur unie.
2. **Given** le plan de coupe actif, **When** il le déplace, **Then** la vue suit sans délai perceptible, et la position du plan est indiquée en mm.
3. **Given** le plan de coupe actif, **When** il inverse le côté visible, **Then** l'autre partie de la pièce s'affiche.
4. **Given** le plan de coupe actif, **When** il clique dans la vue, **Then** seules les parties visibles peuvent être sélectionnées.
5. **Given** le plan de coupe actif, **When** il le désactive, **Then** la pièce entière réapparaît ; ses dimensions et son volume n'ont jamais changé.

---

### User Story 4 - Étendre une sélection (Priority: P3)

À partir d'un perçage, l'utilisateur sélectionne tous ceux de même diamètre. À partir d'une face, il ajoute celles qui la prolongent sans arête vive.

**Why this priority**: c'est un gain de temps sur les pièces à nombreux perçages ou congés. La sélection une par une reste possible.

**Independent Test**: sur une pièce avec quatre perçages de 5 mm et deux de 3 mm, partir d'un perçage de 5 mm et demander les semblables. Sur une pièce à congés, partir d'un plat et demander les faces tangentes.

**Acceptance Scenarios**:

1. **Given** un perçage sélectionné, **When** l'utilisateur choisit « Sélectionner les semblables », **Then** tous les perçages de même diamètre s'ajoutent à la sélection, et aucun autre.
2. **Given** une face sélectionnée, **When** il choisit « Étendre aux faces tangentes », **Then** les faces qui la prolongent sans arête vive s'ajoutent, de proche en proche.
3. **Given** une face sans voisine tangente, **When** il choisit cette action, **Then** la sélection ne change pas et l'application le dit.
4. **Given** une sélection sans perçage, **When** il regarde « Sélectionner les semblables », **Then** l'action est grisée avec une explication.
5. **Given** une face sous le curseur, **When** il fait un clic droit, **Then** ces deux actions lui sont proposées.

### Edge Cases

- L'extension est en majuscules (`.STEP`, `.STP`) : le fichier est accepté.
- Le nom du fichier contient des accents, des espaces ou des caractères non latins : il est accepté et affiché tel quel.
- Plusieurs fichiers sont déposés à la fois : aucun n'est importé, et un message demande d'en déposer un seul.
- Le fichier est déposé à côté de la vue 3D : l'application reste ouverte et rien n'est perdu.
- Un import est demandé pendant un autre traitement : il est refusé avec une explication.
- Le moteur est arrêté : l'import est grisé avec une explication. La pièce déjà affichée reste manipulable et sélectionnable.
- Le noyau de lecture s'arrête brutalement sur un fichier : une erreur claire s'affiche et un nouvel import est possible sans relancer l'application.
- Le fichier est vide, ou ne contient que des esquisses ou des surfaces : il est refusé comme fichier sans solide fermé.
- L'utilisateur renonce au choix du solide : la pièce précédente, s'il y en avait une, est de nouveau affichée.
- La page est rechargée pendant le choix du solide : le choix est de nouveau proposé, ou l'import est à refaire ; aucune pièce n'est importée à l'insu de l'utilisateur.
- Le fichier contient un seul solide fermé et des surfaces isolées : le solide est importé, et un message signale que le reste a été ignoré.
- Un trou est fraisé : son cylindre est un perçage, et sa fraisure une face « autre » qu'on ajoute par Ctrl + clic.
- Un trou est lamé : il donne deux perçages alignés, un par diamètre, et le fond du lamage est un plan.
- Un bord intérieur arrondi, un congé creux ou le bout d'une rainure n'est pas un perçage : c'est une face « cylindre ».
- Un arbre ou un bossage rond n'est pas un perçage, car la matière est à l'intérieur du cylindre.
- Deux perçages alignés de même diamètre, séparés par un vide (une chape), restent deux perçages distincts.
- La pièce n'a aucun perçage : le nombre affiché est 0 et le navigateur le dit, sans liste vide inexpliquée.
- La pièce est loin de l'origine de son fichier : elle est quand même cadrée et manipulable.
- L'unité corrigée donne encore une taille douteuse : l'avertissement reste affiché avec les nouvelles dimensions.
- Le plan de coupe passe exactement sur une face plane de la pièce : l'affichage reste net, sans scintillement.
- L'utilisateur clique sur la matière tranchée : ce n'est pas une face de la pièce, la sélection ne change pas.
- La page est rechargée, ou un second onglet est ouvert : la pièce importée est retrouvée.
- L'utilisateur clique très vite, ou glisse en cliquant : un mouvement de vue ne change pas la sélection.

## Requirements *(mandatory)*

### Functional Requirements

**Import**

- **FR-001** : L'étape Modèle DOIT proposer un bouton « Importer un STEP » et accepter le dépôt d'un fichier dans la vue 3D, avec le même résultat.
- **FR-002** : L'application DOIT accepter les fichiers `.step` et `.stp`, sans tenir compte des majuscules.
- **FR-003** : Un fichier STL, OBJ ou 3MF DOIT être refusé avec le conseil d'exporter en STEP depuis Fusion. Tout autre format DOIT être refusé en rappelant les formats acceptés.
- **FR-004** : Une pièce importée DOIT être un seul solide fermé.
- **FR-005** : Si le fichier contient plusieurs solides fermés, l'application DOIT les montrer tous dans la vue 3D et les lister avec leur nom, leurs dimensions et leur volume, du plus gros au plus petit. L'utilisateur DOIT pouvoir en désigner un, dans la vue ou dans la liste, puis valider ou renoncer. Aucun choix NE DOIT être fait à sa place.
- **FR-006** : Si le fichier ne contient aucun solide fermé, l'import DOIT être refusé avec une explication et une piste de correction.
- **FR-007** : L'unité du fichier DOIT être lue, et la pièce convertie en mm.
- **FR-008** : Si la plus grande dimension de la pièce est inférieure à 1 mm ou supérieure à 1000 mm, l'application DOIT afficher la pièce avec un avertissement d'unité probable qui rappelle les dimensions lues. L'utilisateur DOIT pouvoir garder cette taille, ou choisir l'unité réelle du dessin (mm, cm, m, pouce) : toutes les mesures sont alors recalculées, sans relire un autre fichier.
- **FR-009** : La progression de l'import DOIT être affichée, et l'import DOIT pouvoir être annulé à tout moment.
- **FR-010** : Un import refusé, échoué ou annulé NE DOIT PAS modifier la pièce déjà affichée.
- **FR-011** : Un fichier illisible DOIT produire un message qui dit ce qui bloque et comment le corriger, sans arrêter ni figer l'application.
- **FR-012** : Un import réussi DOIT remplacer la pièce précédente et vider la sélection. Le fichier d'origine NE DOIT jamais être modifié.
- **FR-013** : La pièce importée DOIT rester disponible tant que l'application tourne, même si la page est rechargée ou ouverte dans un autre onglet.

**Vue 3D**

- **FR-014** : La pièce DOIT être affichée ombrée, avec ses arêtes visibles, et s'écarter de moins de 0,05 mm de la géométrie d'origine.
- **FR-015** : L'utilisateur DOIT pouvoir choisir entre trois modes d'affichage : ombré avec arêtes (par défaut), ombré, transparent.
- **FR-016** : La vue DOIT se cadrer automatiquement sur la pièce après l'import. « Cadrer tout » DOIT ensuite cadrer la pièce.
- **FR-017** : L'utilisateur DOIT pouvoir activer un plan de coupe perpendiculaire à X, Y ou Z, le déplacer sur toute l'étendue de la pièce, inverser le côté visible et le désactiver. La position du plan DOIT être indiquée en mm. La matière tranchée DOIT apparaître pleine, d'une couleur unie qui la distingue des faces de la pièce et des vides.
- **FR-018** : Le plan de coupe et les modes d'affichage NE DOIVENT changer que l'affichage, jamais la pièce ni ses mesures.

**Sélection de faces**

- **FR-019** : La face ou le perçage sous le curseur DOIT passer en surbrillance, avec un aspect distinct de la sélection.
- **FR-020** : Un clic DOIT sélectionner la face visible la plus proche et remplacer la sélection. Ctrl + clic DOIT ajouter, ou retirer si l'élément est déjà choisi. Échap ou un clic dans le vide DOIT vider la sélection.
- **FR-021** : Un geste de navigation NE DOIT PAS modifier la sélection, et une partie masquée par le plan de coupe NE DOIT PAS pouvoir être sélectionnée.
- **FR-022** : Le panneau Propriétés DOIT décrire la face sélectionnée : type (plan, cylindre, autre), aire, et diamètre pour un perçage. Pour plusieurs éléments, il DOIT indiquer leur nombre et leur aire totale.
- **FR-023** : Les perçages DOIVENT être reconnus, qu'ils soient traversants ou borgnes, y compris quand leur cylindre est découpé en plusieurs faces, et se sélectionner d'un seul clic. Un perçage a un seul diamètre : la fraisure, le fond et le lamage n'en font pas partie.
- **FR-024** : Une surface cylindrique qui n'entoure pas un trou complet (congé, bout de rainure, arbre) NE DOIT PAS être comptée comme perçage.
- **FR-025** : Le navigateur DOIT lister les perçages, groupés par diamètre avec leur nombre. Un clic sur un perçage ou un groupe DOIT le sélectionner, et la liste DOIT refléter la sélection faite dans la vue.
- **FR-026** : « Sélectionner les semblables » DOIT ajouter à la sélection tous les perçages de même diamètre que ceux déjà choisis.
- **FR-027** : « Étendre aux faces tangentes » DOIT ajouter, de proche en proche, les faces reliées à la sélection sans arête vive.
- **FR-028** : Ces deux actions DOIVENT être proposées dans le panneau Propriétés et au clic droit. Quand elles ne s'appliquent pas, elles DOIVENT être grisées avec une explication.
- **FR-029** : Réimporter le même fichier DOIT redonner les mêmes faces et les mêmes perçages, désignés de la même façon. Les features suivantes s'appuient dessus.

**Informations de la pièce**

- **FR-030** : L'application DOIT afficher le nom du fichier, les dimensions X × Y × Z en mm, le volume en cm³, le nombre de faces et le nombre de perçages.
- **FR-031** : Les textes DOIVENT exister en français et en anglais, et les nombres suivre le format de la langue choisie.
- **FR-032** : Tant que l'étape Étude n'existe pas, son infobulle NE DOIT PAS demander un modèle déjà importé.

### Key Entities

- **Pièce** : le solide importé. Elle a un nom de fichier, une unité (celle du fichier, ou celle corrigée par l'utilisateur), des dimensions, un volume, des faces et des perçages. Une seule est ouverte à la fois.
- **Solide candidat** : un des solides d'un fichier qui en contient plusieurs, avec de quoi le reconnaître (nom s'il existe, dimensions, volume).
- **Face** : une surface de la pièce. Elle a un type, une aire, une position, des faces voisines, et une désignation stable pour un même fichier.
- **Perçage** : la paroi cylindrique d'un trou rond, traversant ou borgne, formée d'une ou de plusieurs faces. Il a un seul diamètre, un axe et une longueur.
- **Sélection** : l'ensemble des faces et perçages choisis. Elle appartient à l'affichage, pas à la pièce.
- **Plan de coupe** : un axe, une position en mm, un côté visible, un état actif ou non.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** : Le volume affiché est à moins de 0,1 % de celui indiqué par Fusion, et chaque dimension à moins de 0,05 mm.
- **SC-002** : Une pièce de 200 faces est importée et affichée en moins de 5 s sur la machine de référence. Il en va de même pour une pièce courante de moins de 500 faces.
- **SC-003** : Un clic sur un perçage M5 donne son diamètre à 0,01 mm près.
- **SC-004** : Dans 100 % des essais avec un fichier corrompu, vide ou renommé, un message clair s'affiche et un import valable réussit ensuite sans relancer l'application.
- **SC-005** : L'annulation d'un import prend effet en moins de 2 s.
- **SC-006** : Sur les pièces de test, tous les perçages sont reconnus et aucune autre surface n'est prise pour un perçage.
- **SC-007** : La vue reste fluide (au moins 30 images par seconde) quand on manipule une pièce, survol et plan de coupe compris, jusqu'à 500 000 triangles affichés.
- **SC-008** : La surbrillance suit le curseur sans retard perceptible (moins de 100 ms).
- **SC-009** : Une personne habituée à Fusion importe sa pièce et sélectionne un perçage du premier coup, sans aide.

## Assumptions

- Les fichiers viennent surtout de Fusion, mais tout STEP valable est accepté.
- L'avertissement d'unité porte sur la plus grande dimension : une plaque de 0,8 mm d'épaisseur et de 100 mm de long n'a rien d'anormal.
- La pièce garde la position et l'orientation de son fichier, pour que la forme finale se replace dans Fusion.
- Les couleurs et les matières du fichier STEP sont ignorées : la pièce est affichée dans le gris neutre de la charte.
- Remplacer la pièce ne demande pas de confirmation : rien n'est encore attaché aux faces, et le fichier d'origine reste sur le disque. La feature 004 reverra ce point.
- La pièce n'est pas conservée après la fermeture de l'application. Un onglet resté ouvert la montre encore tant que le moteur est arrêté, puis la vue se vide quand il redémarre. L'enregistrement arrive avec la feature 003.
- La sélection, le mode d'affichage et le plan de coupe ne sont pas conservés après un rechargement de la page.
- Deux perçages ont le même diamètre quand l'écart est inférieur à 0,01 mm.
- La feature 001 fournit la vue 3D, la navigation, le suivi et l'annulation des traitements longs, la langue et le thème.

## Hors périmètre

- Modification de la géométrie
- Assemblages à plusieurs pièces
- Mesures entre deux faces
- Enregistrement de la pièce dans un projet (feature 003)
- Remplacement d'une pièce en gardant l'étude (feature 011)
