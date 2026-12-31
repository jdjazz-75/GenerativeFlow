# Recherche : Définition de l'étude

Mesures faites le 31/12/2026 sur la machine de référence, avec les pièces de `make_parts.py` et deux pièces réelles.

## R1. Matière conservée : un solide, calculé par le moteur

**Décision** : une zone conservée est la matière située **sous la face, perpendiculairement à elle, sur l'épaisseur choisie, à l'intérieur de la pièce**. Le moteur la construit à partir des triangles de la face, puis la coupe par la pièce avec `manifold3d`. Le même solide sert à la masse, aux recouvrements et au dessin.

- Face plane ou perçage : un seul bloc, les triangles et les mêmes décalés vers l'intérieur, fermés sur les côtés.
- Autre face : un bloc par côté de vue (six directions), pour que les blocs ne se recouvrent pas eux-mêmes.
- Là où la face est plus courbe que l'épaisseur (congé de 1 mm conservé sur 3 mm), un petit bloc convexe par triangle.
- Pièce dont le maillage n'est pas fermé (rare, voir `tessellation.py`) : les blocs ne sont pas coupés, et la masse est donnée sans cette coupe.

**Pourquoi** :

| Essai | Obtenu | Attendu |
|---|---|---|
| Tube de 3 mm autour d'un perçage de 5 mm, plaque de 20 mm | 1505,5 mm³ | 1508,0 mm³ (calcul à la main) |
| Bille, tige, congé, aile mince, à 0,5 et 3 mm | identique au bloc par triangle, à 0,1 % | |
| Volume d'une pièce relu depuis son maillage | écart de 0,06 % au plus | |
| Décalage simple, sans les deux précautions ci-dessus | volume négatif sur un congé, trop grand de 12 % sur une bille | |

La feature 005 aura besoin de savoir quels voxels sont conservés, et la feature 007 de réunir ces zones à la forme obtenue : elles partiront du même solide.

**Écarté** :
- Dessin côté client à partir des axes et rayons (orientation de départ) : exact pour un perçage, mais une épaisseur plus grande que la pièce dépasserait de l'autre côté, ce que FR-028 interdit. Il aurait aussi fallu une seconde définition pour la masse.
- Points répartis dans la pièce et distance à la face : approché, et ne se dessine pas.
- Noyau CAO : lent, et peut planter.

## R2. Où tourne ce calcul

**Décision** : un second processus de travail, réservé aux contrôles, avec le même `JobManager` que les traitements longs. Un service appelle ce processus et attend sa réponse. Il garde en mémoire la dernière pièce et les zones déjà construites.

**Pourquoi** :
- `manifold3d` bloque Python pendant un booléen : jusqu'à 0,5 s dans un cas courant, 1,7 s si les 490 faces d'une pièce sont conservées. Dans le processus de l'API, plus rien ne répondrait (principe IV : 200 ms).
- Le processus de calcul existant ne fait qu'un traitement à la fois. Pendant une optimisation de la feature 006, l'étude ne pourrait plus être contrôlée.
- `JobManager` sait déjà relancer un processus planté, l'arrêter avec l'application et tenir un journal.

**Écarté** : `ProcessPoolExecutor` (peut survivre à une application tuée, et refait ce qui existe) ; un fil dans l'API (bloqué, voir ci-dessus).

## R3. Durées

| Pièce | Perçages conservés | Première fois | Ensuite, si seules les forces changent |
|---|---|---|---|
| `bracket`, 12 faces | tous | moins de 50 ms | quelques ms |
| `plate_500`, 490 faces, 124 000 triangles | 3 et le dessus | 0,6 s | quelques ms |
| `plate_500` | les 484 | 1,1 s | quelques ms |

L'interface attend 150 ms après la dernière frappe avant de demander. SC-005 (1 s) est donc tenu, sauf pour une pièce extrême où tout est conservé d'un coup. Mesuré sur le code final : 2,1 s dans l'interface pour les 484 perçages de `plate_500`, à la création et à chaque changement d'épaisseur ; 0,6 s de calcul pour les 196 de `plate_200`.

Essayé pour ce cas, et écarté : ne pas couper par la pièce les zones qui ne peuvent pas en sortir. Le calcul passe de 1,3 à 1,6 s à 1,0 à 1,2 s : la limite n'est toujours pas tenue à coup sûr, pour une règle délicate de plus dans le moteur. Moins de cœurs, ou un découpage en morceaux, est plus lent.

## R4. Pièce libre de bouger

**Décision** : chaque sommet d'une face fixée bloque un ou trois déplacements : sa normale pour un appui glissant, les trois axes pour une fixation fixe. Un mouvement d'ensemble (3 translations, 3 rotations) est libre s'il n'est arrêté par aucun de ces points. On assemble une matrice 6 × 6 et on regarde ses valeurs propres.

- Les normales du maillage viennent de la surface exacte (feature 002). Un perçage laisse donc bien sa rotation libre, ce que les triangles seuls ne diraient pas.
- Les bras de levier sont divisés par l'étendue des fixations, pas par celle de la pièce : une petite face vissée reste une fixation.
- Les mouvements libres sont nommés, X, Y ou Z d'abord, et sinon par leur direction. Exemple : un appui glissant sur une face horizontale laisse « glisser selon X, glisser selon Y, tourner autour de Z ».

**Écarté** : compter les fixations (deux appuis glissants parallèles ne suffisent pas) ; lancer un calcul (interdit par FR-040).

## R5. Contenu du projet : version 2

**Décision** : `studies` (liste) et `active_study_id` remplacent `study`. `schema_version` passe à 2, avec une fonction de mise à jour qui garde la matière et donne les valeurs de départ au reste. La liste est là dès cette étape, même si plusieurs études n'arrivent qu'avec la user story 5 : le format ne change ainsi qu'une fois.

- **Identifiant** : chaque étude, cas, fixation, effort et zone a un identifiant tiré au sort. Il sert aux contrôles, au navigateur et à l'affichage, jamais montré.
- **Nom** : études et cas ont un nom **facultatif dans le fichier**. Sans nom choisi, l'écran affiche « Étude 1 » ou « Cas 1 » d'après leur numéro, dans la langue en cours. Aucun texte n'est donc écrit par Python, et passer en anglais traduit tout.
- **Numéro** : fixations, efforts et zones gardent le numéro reçu à la création, même si un autre est supprimé.
- **Position** : les zones interdites sont dans le repère du fichier STEP, celui que l'utilisateur lit.

## R6. Direction d'un effort

**Décision** : le projet garde le choix fait (« face », X, Y, Z ou vecteur, et inversé ou non), pas le vecteur calculé. Le moteur en tire le vecteur, et l'interface fait de même pour la flèche.

- « Face » : l'opposé de la normale sortante pour des plans, l'axe pour des perçages. Refusé si les orientations diffèrent de plus de 1°, ou pour toute autre face.
- Deux plans opposés n'ont pas la même orientation. Deux perçages parallèles, si.
- La règle est donc écrite des deux côtés, en quelques lignes : la flèche doit suivre la souris sans attendre le serveur. Un même jeu de cas la vérifie de chaque côté.

La force est répartie uniformément sur l'aire des faces choisies ; la répartition elle-même appartient à la feature 005.

## R7. N et kg

**Décision** : l'API et le projet ne connaissent que des newtons. L'interface convertit, et arrondit au millionième de newton : `10 × 9,81` donne sinon `98,10000000000001`. L'unité affichée est une préférence de l'application (`force_unit`), **kg par défaut** : une erreur d'unité donne alors une pièce trop solide plutôt que trop faible.

Rouvrir un effort sans toucher à sa valeur ne la change pas : le nombre n'est relu que s'il a été tapé. Sinon, 32,7 N affichés « 3,3333 kg » deviendraient 32,6997 N.

## R8. Contrôles

**Décision** : `POST /api/study/check` reçoit l'étude telle qu'elle est à l'écran et répond par une liste de codes, avec les éléments en cause et les mesures. L'interface n'attend donc pas l'enregistrement, différé de 1 s. Les règles sont des fonctions pures de `engine/validation`. L'interface n'en refait aucune : elle choisit le texte, la ligne et l'outil à ouvrir d'après le code.

- La liste a quatre lignes fixes : fixations, efforts, masse visée, zones. Chacune est prête si aucun code ne la concerne ; sinon, ses erreurs et avertissements s'affichent dessous. Dire ce qui est prêt ne demande donc aucune règle de plus.
- Les masses se déduisent des volumes et de la masse volumique dans l'interface, comme la masse estimée pendant la saisie.
- Un recouvrement plus petit que l'écart du maillage n'en est pas un : la zone interdite est réduite de 0,1 mm avant la comparaison. Sans cela, un cylindre posé sur la face d'un perçage serait refusé.
- L'étape Calcul se grise d'après cette même réponse. La feature 005 refera le contrôle au lancement, côté serveur.

**Écarté** : contrôler à l'enregistrement et diffuser le résultat (plus d'une seconde de retard, et une étude non enregistrée ne serait pas contrôlée).

## R9. Outils et annulation

**Décision** : un store `lib/study/studyStore` tient l'outil ouvert et sa saisie. L'étude du projet ne change qu'à la validation, par un seul appel : c'est ce qui donne un seul Ctrl + Z. La vue 3D dessine l'étude **avec** la saisie en cours.

- Les faces d'un outil **sont** la sélection en cours : mêmes gestes, mêmes extensions (semblables, tangentes), aucune règle nouvelle.
- Une saisie abandonnée ne laisse rien : annuler, changer d'étape, fermer le projet, ou Ctrl + Z.
- L'historique garde la liste des études et celle qui est active. Changer d'étude active est enregistré, mais n'entre pas dans l'historique.
- Annuler et rétablir montrent l'étude qui change ou qui revient, même si une autre était affichée : sans cela, la modification se ferait hors de vue.
- Changer d'étude ferme l'outil ouvert, vide l'élément choisi et oublie les réponses du moteur sur l'autre étude : une liste de contrôle ou une matière conservée ne parle jamais d'une étude qui n'est pas affichée.
- Montré ou masqué, cas affiché et élément sélectionné restent dans la page : ils ne sont ni enregistrés ni annulables.

## R10. Dessin

**Décision** :

| Élément | Dessin |
|---|---|
| Fixation | Faces teintées en violet dans la géométrie existante, et un cadenas posé dessus. Un appui glissant a un autre symbole |
| Effort | Flèche orange (cylindre et cône) et sa valeur. Longueur proportionnelle à la force, la plus grande de l'étude valant 40 % du rayon de la pièce, jamais moins du quart de celle-ci |
| Zone conservée | Maillage du moteur, vert transparent, coupé par le plan de coupe. Net là où il atteint la surface de la pièce, plus pâle à travers elle : son épaisseur se voit sans passer en transparence |
| Zone interdite | Cylindre ou boîte de three.js, rouge transparent, avec ses arêtes. Nette devant la pièce, plus pâle dans la matière ou derrière elle. Plus pâle aussi pendant sa saisie, pour que ses poignées se voient |

- Symboles et valeurs sont de vrais éléments de la page, posés sur la vue par `Html` de drei : icônes Lucide, lisibles par un lecteur d'écran, et vérifiables dans les parcours.
- La flèche touche la surface : pointe sur la face si elle appuie, départ sur la face si elle tire. Sur un perçage, elle part du milieu de l'axe.
- `TransformControls` de drei pour les poignées, seulement quand l'outil Zone interdite est ouvert. La navigation est suspendue pendant qu'on tire, et la pièce ne réagit pas à la souris tant qu'elle est sur une poignée.
- Une poignée remplit les champs de l'outil, rien d'autre : la vue se redessine d'après eux. Elle avance par pas ronds, selon la taille de la pièce (0,1 mm pour une pièce de 100 mm).
- Les poignées sont posées sur le point qui ne bouge pas quand la taille change : milieu d'une boîte, départ d'un cylindre. Un cylindre glisse seulement le long de son axe.
- Le maillage vert passe par le format binaire de la feature 002.

## R11. Côté du cylindre interdit

**Décision** : au premier choix d'un perçage, un rayon part du milieu de son axe dans chaque sens. Le cylindre va du côté libre. Si les deux le sont, il suit le sens de l'axe ; un bouton le retourne. L'interface a déjà l'arbre de recherche nécessaire (`three-mesh-bvh`), la réponse est immédiate.

**Écarté** : le calculer à l'import, pour chaque perçage : du temps perdu sur un import déjà proche de sa limite, pour des zones rarement utilisées.

## R12. Unité corrigée après coup

**Décision** : `change_model` multiplie les positions et dimensions des zones interdites par le rapport des deux unités. Faces, épaisseurs et forces ne changent pas. L'historique de la page est vidé, car ses états sont à l'ancienne échelle.

## R13. Dépendance

**Décision** : `manifold3d` 4.0.0 (Apache 2.0), prévu par la constitution. Il existe pour Windows et Python 3.13, avec ses types, et ne demande que NumPy.
