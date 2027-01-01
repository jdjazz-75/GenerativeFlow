# Recherche : Moteur de calcul et analyse statique

Mesures faites le 01/01/2027 sur la machine de référence, avec des essais jetables qui partent de `prototypes/solver_multigrid.py`. Sauf mention contraire : E = 2 000 MPa, ν = 0,35.

## R1. Matière d'un voxel : sa part exacte, pas tout ou rien

**Décision** : un voxel traversé par la surface garde la part de matière exacte qu'il contient. Chaque triangle est découpé par les plans de la grille, et le volume sous chaque morceau donne la part, puis les moments de la matière du voxel (27 intégrales). La raideur de ce voxel « coupé » est calculée avec eux, sur sa vraie matière.

**Pourquoi** : poutre encastrée qui ne tombe pas juste sur la grille, écart de la flèche avec la théorie.

| Méthode | Écart selon la finesse |
|---|---|
| Voxel plein si son centre est dans la pièce (prototype) | de −22 à +8 %, sans tendance, parfois impossible à résoudre |
| Raideur multipliée par la part de matière | de −6 à −43 % |
| **Voxel coupé, intégré sur sa matière** | **de −0,3 à −0,9 %, même avec 1,6 voxel d'épaisseur** |

Le volume calculé est celui de la pièce, à l'arrondi près. Il n'y a plus de rayon à décaler.

- Une part de moins de 1/10 000 est ignorée.
- Un très petit morceau tient mal ses nœuds : on lui ajoute un peu de la raideur d'un voxel plein, 0,03 % en proportion du vide. Effet sur la flèche de l'équerre : 0,03 %.

**Limite connue** : deux parois séparées par moins d'un voxel peuvent se trouver dans le même voxel, et sont alors collées.

**Écarté** : lancer de rayons en colonnes (orientation de départ), voir le tableau ; grille deux fois plus fine près des bords : huit fois plus de mémoire pour un résultat moins bon.

## R2. Élément : le cube, avec des modes de flexion internes

**Décision** : le cube à 8 nœuds du prototype, auquel on ajoute 9 modes internes de flexion, éliminés une fois pour toutes dans sa matrice. Le produit par cette matrice ne coûte pas plus cher.

| Voxels dans l'épaisseur d'une poutre | 8 | 4 | 2 |
|---|---|---|---|
| Cube simple | −2,1 % | −5,1 % | −15 % |
| **Cube avec modes internes** | **−1,1 %** | **−1,3 %** | **−1,8 %** |

L'optimisation de la feature 006 utilisera des parois de quelques voxels : c'est là que le gain compte.

**Limite connue** : ces modes sont faits pour une flexion dans le sens de la grille. Dans une poutre très inclinée (20, 35 et 15 degrés), la flèche est sous-estimée, mais l'écart diminue comme le carré de la taille des voxels.

| Voxels dans l'épaisseur, poutre très inclinée | 4 | 6,3 | 9 | 12 |
|---|---|---|---|---|
| Flèche | −7,3 % | −3,8 % | −2,4 % | −1,9 % |
| Contrainte à la surface | +1,7 % | +2,2 % | +2,3 % | |

La spec demande 5 % sur la contrainte dès 4 voxels (FR-003), ce qui est tenu. Pour la flèche, les tests le demandent à partir de 6 voxels, et vérifient que l'écart à 4 voxels diminue bien à cette vitesse.

## R3. Produit matrice-vecteur

**Décision** : sans assemblage, avec trois noyaux Numba.

- **Voxels pleins** : rangée par rangée, en 4 couleurs, pour que le processeur traite plusieurs voxels à la fois. Une transformation d'additions et de soustractions ramène la matrice 24 × 24 à 8 petits blocs 3 × 3. Vitesse : 101 millions de voxels par seconde, contre 40 pour le prototype. Écart avec le produit assemblé : 2 × 10⁻¹⁶.
- **Voxels coupés** : une matrice par voxel, en 8 couleurs. Elle est exprimée sur les 18 façons qu'a un cube de se **déformer**, sans les 6 mouvements d'ensemble.
- **Fixations** : une matrice par voxel touché, même parcours.

**Pourquoi 18 et pas 24** : une matrice 24 × 24 en simple précision a fait échouer une plaque de 200 × 60 × 2 mm. L'arrondi laisse croire qu'un mouvement d'ensemble demande un effort. C'est infime pour un voxel, mais une plaque souple en compte 40 000, et le résultat change de signe :

| Voxels dans l'épaisseur | 1,6 | 2,0 | 2,2 | 2,6 | 2,9 |
|---|---|---|---|---|---|
| Flèche, simple précision | +25 | −160 | +169 | −58 | −18 |
| Flèche, double précision | −160,2 | −160,5 | −159,6 | −160,2 | −160,4 |

(Théorie d'une poutre : −166,7 mm ; une plaque large est un peu plus raide.) Écrite sur les 18 déformations, la matrice ne peut plus avoir ce défaut, même en simple précision, et prend 1,3 ko au lieu de 4,6.

Cet essai devient un test de référence.

**Écarté** : 8 couleurs par voxel pour les pleins (orientation de départ) : les voxels d'une même couleur ne se suivent pas en mémoire.

## R4. Résolution

**Décision** : gradient conjugué, préconditionné par une multigrille géométrique.

- Un cycle en V, avec 3 passages de Jacobi (amortis à 0,45) avant et après.
- Dans les voxels qui portent des ressorts, ce lissage résout le voxel entier (24 inconnues) au lieu d'un nœud à la fois.
- Dimensions multiples de 16. Chaque niveau double la taille des voxels, la part de matière d'un grand voxel est la moyenne des petits. La descente s'arrête dès que SciPy peut résoudre le niveau directement (moins de 20 000 inconnues), ou à 4 voxels d'épaisseur.
- Les voxels vides sont vraiment vides : leurs nœuds ne participent pas.
- Arrêt quand le résidu a été divisé par un million. Au-delà de 1 000 itérations, ou si le résidu stagne, c'est un échec.

| Pièce | Voxels | Itérations | Mémoire |
|---|---|---|---|
| Équerre, deux perçages fixés | 28 000 | 13 | 0,3 Go |
| Équerre | 105 000 | 13 | 0,4 Go |
| Équerre | 1 034 000 | 23 | 1,8 Go |
| Plaque de 2 mm, encastrée d'un côté | 31 000 | 50 | 0,3 Go |
| Plaque de 2 mm | 118 000 | 22 | 0,6 Go |
| Plaque de 2 mm | 1 094 000 | 28 | 3,6 Go |

- **Le lissage par voxel est ce qui compte le plus** : sans lui, l'équerre tenue par ses perçages demande 65 itérations à 100 000 voxels, et plus de 108 à 1 million. Tenue par son dos, 17.
- Durée par cas à 100 000 voxels : 1 à 2 s. SC-006 (30 s, deux cas) est largement tenu, et la feature 006 en profitera à chacune de ses étapes.
- Le déplacement ne change plus à la sixième décimale entre un résidu de 10⁻⁴ et de 10⁻⁸.
- Le niveau grossier de la grande plaque prend la moitié de la mémoire. C'est le cas à surveiller (limite : 4 Go).

**Écarté** : lissage de Chebyshev, pas meilleur une fois réglé, et qui diverge s'il l'est mal ; descendre à 2 voxels d'épaisseur, deux fois plus d'itérations sur une plaque.

## R5. Fixations et efforts : répartis exactement sur la face

**Décision** : chaque triangle d'une face est découpé en bandes depuis sa pointe, puis en morceaux d'un demi-voxel au plus. Chacun porte un point, son aire et sa normale.

Couper les triangles en deux, encore et encore, donnait 60 fois trop de points sur les triangles en aiguille. Sur une plaque de 200 × 120 mm à 1 million de voxels, cela prenait 65 s et 6 Go, contre moins d'une seconde.

- **Fixation** : en chaque point, un ressort de raideur `100 × E / h` par mm². Dans les trois directions si elle est fixe, selon la normale si elle est glissante.
- **Effort** : en chaque point, une part de la force en proportion de l'aire.
- Un point agit sur les 8 nœuds de son voxel selon sa position exacte. La force totale et son moment sont donc exacts, même sur une face plus petite qu'un voxel.

**Pourquoi** : le prototype accrochait des ressorts de 1 000 × E × h aux nœuds proches.

| Allongement d'une barre qui ne tombe pas juste sur la grille | Écart |
|---|---|
| Ressorts aux nœuds proches | jusqu'à −7,3 % |
| **Ressorts répartis sur la face** | **0,2 %** |

| Raideur répartie, équerre à 100 000 voxels | 30 | **100** | 1 000 |
|---|---|---|---|
| Itérations | 13 | **14** | 23 |
| Déplacement maximal (mm) | 2,039 | **2,037** | 2,032 |

Une raideur de 100 revient à allonger la pièce d'un centième de voxel : invisible. Le principe demandé, des ressorts et pas d'élimination, est gardé.

## R6. Contrainte à la surface

**Décision** : la déformation est lue au centre de la matière de chaque voxel. Pour un point de la surface, on regarde les voxels situés à moins de 2 voxels d'un centre placé 1,25 voxel **sous** ce point, on y ajuste une variation du second degré, et on la lit au point.

- Dans une paroi mince, ce centre ne va jamais plus loin que le milieu de la paroi.
- Seuls comptent les voxels que l'on rejoint de proche en proche : une paroi ne voit pas celle d'en face, de l'autre côté d'une fente.

**Pourquoi** : le centre d'un voxel n'est pas sur la surface, or c'est là qu'une pièce travaille le plus. Une simple interpolation entre centres donne 31 % de moins dans une paroi de 4 voxels. Et les voxels de surface presque vides sont les moins justes (jusqu'à +17 %) : centrer la lecture plus bas leur donne peu de poids.

| Pire écart sur quatre orientations | Bord d'un trou, 8 voxels | 12 voxels | 17 voxels | Poutre, 4 à 9 voxels |
|---|---|---|---|---|
| Variation linéaire, centrée sur le point | −20 % | −11 % | −5 % | +3,6 % |
| Second degré, centré sur le point | −13 % | −5,1 % | −3,8 % | +6,7 % |
| **Second degré, centré 1,25 voxel dessous** | **−10 %** | **−3,6 %** | **−1,1 %** | **+2,7 %** |

La tolérance de la plaque percée peut donc descendre de 15 % à 5 %, à partir de 12 voxels sur le diamètre. En dessous, la contrainte au bord d'un trou est **sous-estimée** : de 10 % avec 8 voxels.

**Erreur évitée** : un premier essai sur un quart de plaque annonçait 1,2 % dès 12 voxels. La contrainte y était lue sur un appui de symétrie, qui la faussait dans le bon sens. Sur la plaque entière, la même méthode donnait −11 %.

Les trois champs en découlent : déplacement, von Mises, et contrainte principale la plus forte en valeur absolue, avec son signe.

## R7. Justesse contrôlée à chaque calcul

**Décision** : après chaque cas, les réactions sont relues **dans les ressorts** et comparées aux efforts demandés, en force et en moment. Au-delà de 0,1 %, c'est un échec. L'écart est rapporté à la somme des forces appliquées, pas à leur résultante : une pièce serrée a une résultante nulle.

Ce contrôle est indépendant du résidu. Il aurait arrêté la plaque fausse de R3, dont le résidu était parfait.

Avant le calcul, les voxels qui se touchent par une face sont regroupés :

- Un groupe sans fixation de moins de 1 % de la matière est un éclat : il est retiré. Relié au reste par une seule arête, il tournerait librement (constaté sur l'équerre à 1 million de voxels : un nœud à 1 km).
- Un groupe plus gros sans fixation est un échec immédiat, « pièce coupée », qui conseille une qualité plus fine.

| Code | Cause annoncée |
|---|---|
| `part_cut` | Une partie de la pièce n'est reliée à aucune fixation : matière trop fine pour la qualité |
| `no_convergence` | Pièce mal fixée, ou matière trop fine pour la qualité |
| `out_of_memory` | Mémoire insuffisante pour la qualité |

## R8. Grille

**Décision** : `h = (volume de la pièce / voxels visés)^(1/3)`. La pièce est centrée dans le plus petit nombre entier de voxels qui la contient, puis la grille est complétée par du vide jusqu'à un multiple de 16.

- Centrer donne exactement le même calcul pour une pièce tournée d'un quart de tour (FR-005), et jamais moins d'un demi-voxel sur les faces extérieures.
- La mémoire dépend de la boîte autant que de la matière : une tige en diagonale peut demander une boîte énorme. L'estimation est faite avant le lancement (FR-032).

**Estimation** (`engine/fineness.py`) : 0,35 Go, plus 200 octets par nœud de la boîte, plus 1 800 octets par voxel de matière.

| Pièce | Voxels | Nœuds de la boîte | Mesuré | Estimé |
|---|---|---|---|---|
| Bloc 60 × 50 × 40 | 1 million | 1,4 million | 0,7 Go | 2,3 Go |
| Plaque 200 × 150 × 2 | 250 000 | 1,5 million | 1,0 Go | 1,0 Go |
| Plaque 200 × 150 × 2 | 1 million | 3,4 millions | 2,4 Go | 2,6 Go |
| Boîte creuse, parois de 3 mm | 1 million | 11,9 millions | 3,4 Go | 4,2 Go |
| Tige de 200 mm, inclinée | 1 million | 26 millions | 6,0 Go | 6,9 Go |

- Elle vise la plaque, dont le niveau grossier coûte le plus cher, et compte donc trop pour un bloc. Mieux vaut cela que l'inverse : quand la mémoire manque, Windows se sert du disque et tout le PC ralentit.
- Une tige inclinée dépasse 4 Go en Très fin. Le PC l'accepte s'il a cette mémoire libre ; sinon la qualité est grisée.
- **Limite constatée** : une boîte creuse à parois minces (150 × 120 × 100, 3 mm) demande 25 à 30 s par cas à 100 000 voxels, contre 2 s pour un bloc : 84 itérations au lieu de 8. La multigrille y converge lentement, parce que les voxels des niveaux grossiers sont plus épais que les parois. À surveiller pour la feature 006.

## R9. Compilation de Numba

**Décision** : le cache de Numba est dans le dossier de données de l'application (`numba-cache`). Une fois le processus de calcul prêt, il compile les noyaux un par un tant qu'aucun travail n'attend. Un travail qui arrive passe entre deux noyaux.

**Pourquoi** : la première compilation dure 32 s, 6 s au plus par noyau. Les lancements suivants relisent le cache en 1,3 s. Dans le dossier de l'application, le cache serait effacé ou refusé selon l'endroit où elle est installée.

**Conséquence** : la compilation n'est ni montrée ni attendue. Un calcul lancé dans la première minute commence simplement plus lentement, à l'étape « Préparation du calcul ».

Le chargement du noyau CAO et de Numba suit la même règle, un module à la fois. Un travail envoyé dès l'ouverture n'attend que ce dont il a besoin.

## R10. Dépendances

| Paquet | Avant | Après | Raison |
|---|---|---|---|
| numba | absent | 0.68.1 | Prévu par la constitution |
| scipy | indirect, 1.18.1 | direct, même version | Solveur du niveau grossier, regroupement des voxels |
| numpy | 2.6.0 | **2.5.5** | Numba 0.68.1, la plus récente, refuse NumPy 2.6. Tous les autres paquets acceptent 2.5 |

## R11. Cas de référence

**Décision** : définis une seule fois dans `engine/fem/reference.py`. Les tests de `tests/validation` et la vérification du panneau « À propos » lisent cette même liste. Les pièces sont construites en mémoire avec `manifold3d` et passent par la chaîne complète : grille, voxels coupés, ressorts, résolution, lecture en surface.

| Cas | Comparé à | Tolérance |
|---|---|---|
| Poutre encastrée | Flèche de Timoshenko | 5 % |
| Poutre encastrée | Contrainte à la surface, à mi-longueur | 5 % |
| Barre en traction | `F L / (E A)` | 2 % |
| Plaque percée en traction | Concentration de Heywood au bord du trou | 5 % |
| Tous | Somme des réactions | 0,1 % |

Leurs dimensions ne tombent volontairement pas juste sur la grille, et la poutre est tournée par rapport aux axes : c'est le cas d'une vraie pièce.

- **Plaque percée** : la plaque entière, fixée par un bout et tirée par l'autre, assez longue pour que la fixation ne se sente plus au trou. Pas le quart que permet la symétrie : la contrainte serait lue sur un appui, là où l'application elle-même la dit peu fiable (voir R6).
- **Flèche de la poutre** : 1,2 % de moins que la théorie même sur une grille fine. Le bout encastré ne peut pas s'amincir, ce que la théorie ignore.
- **En plus, dans les tests seulement** : comparaison avec un solveur direct de SciPy, pièce tournée d'un quart de tour, effort doublé, plaque mince, appui glissant, pièce serrée, pièce coupée, arrêt avant convergence.
- **Version du calcul** : une empreinte des fichiers de `engine/` et de `requirements.lock`. Si elle change, la vérification est à refaire.

## R12. Vitesse du PC

**Décision** : chaque calcul réussi d'au moins 20 000 voxels mesure la durée d'une itération, divisée par le nombre de voxels. La dernière valeur est gardée dans `speed.json`, avec le nombre d'itérations. Rien n'en est affiché dans cette feature.

## R13. Résultats à la surface (user story 2)

**Décision** : les triangles de la pièce sont découpés jusqu'à la taille d'un voxel, et chaque sommet reçoit ses valeurs. Une arête est coupée en son milieu si elle est trop longue, quel que soit le triangle : deux triangles voisins restent donc jointifs, et la coupe de la vue 3D fonctionne encore.

**Plans et cylindres, remplis de nouveau** : le maillage d'une pièce a des triangles en aiguille, longs comme la face entière. Les couper en deux jusqu'à un voxel donnerait 10 à 30 fois trop de triangles. Ces faces sont donc dépliées à plat, et remplies avec des points réguliers, sans toucher à leur bord. Les autres faces sont coupées telles quelles. Pour la plaque de 500 faces et deux cas, le fichier pèse 23 Mo (`engine/geometry/fine_surface.py`).

Le tout est écrit dans un fichier binaire du projet, `analyses/<identifiant>/surface.bin`, à côté d'un `analysis.json` lisible. Le navigateur ne fait plus que colorier : changer de cas ou de champ ne demande rien au serveur (SC-010).

**Zone peu fiable** : les sommets à moins de 2 voxels d'un point de fixation ou d'effort. Elle dépend du cas affiché, puisque chaque cas a ses propres efforts.

**Deux échelles de couleurs**, parce qu'il y a deux sortes de valeurs :

| Échelle | Champs | Couleurs |
|---|---|---|
| Niveau | Déplacement, von Mises | Une seule teinte (bleu-vert), du clair au foncé |
| Signée | Traction et compression | Ocre pour étiré, bleu pour comprimé, gris neutre à zéro. Centrée sur zéro |

- Une même règle se lit partout : plus c'est foncé, plus c'est fort. L'arc-en-ciel habituel des logiciels de calcul est écarté : il montre des frontières qui n'existent pas, et les daltoniens y confondent le fort et le faible.
- Aucune de ces teintes n'est celle d'une fixation, d'un effort, d'une zone conservée ou interdite.
- Les couleurs sont les mêmes en clair et en sombre : une capture d'écran se compare à une autre. La lumière de la vue ne change la clarté que de 20 % au plus.
- La coupe est hachurée en gris : aucune valeur n'est connue dans la matière, et la hachure le dit.
- `colorScale.test.ts` contrôle la clarté, qui ne fait que baisser, et l'écart entre couleurs (8 au moins, distance OKLab × 100), pour la vue ordinaire et trois sortes de daltonisme.

**Écarté** : renvoyer les voxels (100 fois plus lourd, en escalier) ; une valeur par sommet de la pièce d'origine (une grande face plane n'en a que 4).

## R14. Analyse périmée (user story 2)

**Décision** : l'analyse garde la partie de l'étude qui compte. L'interface la compare à l'étude en cours. Rien n'est marqué sur le disque : annuler un changement la rend de nouveau à jour, sans code pour cela.

## R15. Parois minces (user story 5)

**Décision** : des points répartis sur la surface lancent chacun un rayon vers l'intérieur, avec `manifold3d`, dans le processus de contrôle de l'étude. La distance jusqu'à l'autre face est l'épaisseur. Elle ne dépend pas de la qualité : une seule mesure par pièce.

- **Arête ou paroi** : près d'une arête vive, la matière est aussi mince qu'on veut, sur n'importe quelle pièce. Deux faces ne font une paroi que si elles sont presque parallèles, à 20° près. À 30°, une des sept pièces réelles essayées aurait reçu un avertissement pour une simple pointe (0,1 mm) ; à 20°, toutes ont donné leur vraie paroi.
- **Rayons courts** : ils s'arrêtent à 2 voxels de la qualité Aperçu. Plus épais, aucune qualité n'est concernée, et la réponse est « aucune paroi mince ». Sur la plaque de 500 faces, un rayon qui traverse toute la pièce rencontre des centaines de perçages : 16 s au total, contre 0,5 s.
- **Nombre** : 20 000 rayons selon l'aire, et au moins 100 par face. Sans ce minimum, une languette ou la paroi derrière un perçage passerait inaperçue sur une grande pièce.
- **Place montrée** : une nervure a partout la même épaisseur. Parmi les points à 1 % du minimum, le plus central est retenu, et marqué dans la vue.
- **Durée** : 0,1 à 0,2 s sur les pièces réelles, 0,5 s sur la plaque de 500 faces.
- **Sans Numba** : les points sont répartis avec NumPy. La répartition de `sampling.py` est compilée, et la charger retardait de 0,6 s le premier contrôle de l'étude. Un test refuse maintenant Numba dans ce processus.
- **Ce qui n'est pas vu** : le fond d'un trou borgne conique très proche de la face opposée, car ses faces sont à plus de 20°.

**Écarté** : compter les voxels (il faudrait refaire la grille à chaque qualité).

## R16. Sonde (user story 3)

**Décision** : tout se lit dans la page, sans rien demander au serveur. Au clic, le rayon du regard est essayé sur chaque triangle de la surface, et les valeurs des trois coins sont mélangées selon la place du point dans le triangle.

- **Pas d'arbre de recherche** : un clic demande un seul rayon. L'essayer partout prend 26 ms pour 500 000 triangles, et 100 ms pour 2 millions, PC bridé. L'arbre de la vue 3D ne sert pas : il est fait sur les triangles d'origine, qui n'ont pas de valeurs.
- **Le point appartient à la pièce**, pas à l'analyse : on garde sa position et le côté extérieur. Après une nouvelle analyse, dont les triangles diffèrent, il est cherché à moins d'un voxel, sur une face tournée du même côté. Une paroi mince ne fait donc pas passer le point sur l'autre face.
- **Plan de coupe** : seule la partie gardée du rayon compte. Si le rayon arrive sur le dos d'une face, il est entré par la matière coupée, où aucune valeur n'est connue : rien n'est sondé.
- **Peu fiable** : il suffit qu'un des trois coins du triangle soit dans la bande de 2 voxels. Une face entièrement chargée est donc peu fiable partout, et l'étiquette en donne la raison.
- **Près de zéro** : en dessous d'un dix-millième du maximum, l'étiquette écrit 0, et « ni étirée ni comprimée ». Un reste de calcul n'a pas de sens, ni de signe.

**Écarté** : lire la valeur au sommet le plus proche, qui saute d'un voxel à l'autre ; une requête au serveur, inutile puisque tout est déjà là.

## R17. Déformée (user story 4)

**Décision** : la carte graphique ajoute à chaque point son déplacement, multiplié par un seul nombre. Le déplacement des points et des arêtes est déjà dans le fichier de résultats : rien n'est demandé au moteur. Animer la pièce ne change que ce nombre, même avec un demi-million de triangles.

Pièce, arêtes et coupe lisent ce même nombre (`ValueGeometry.bend`). Le maximum et la sonde le suivent aussi, et un clic de la sonde cherche le point sur la pièce telle qu'elle est dessinée.

**Facteur choisi d'office** : le plus grand mouvement est dessiné à environ 10 % de la plus grande dimension de la pièce, et le facteur n'a qu'un chiffre non nul (4, 20, 3000).

| Pièce | Facteur de départ | Réglage |
|---|---|---|
| Raide (moins de 10 % de mouvement réel) | Environ 10 % de la pièce | De 1 à 5 fois ce facteur |
| Souple (de 10 à 50 %) | 1 : la déformation réelle se voit déjà | Autour de 1 |
| Beaucoup trop souple (plus de 50 %) | Moins de 1, sinon la pièce sortirait de la vue | Jusqu'à 1 |
| Immobile | Aucun : l'application le dit | |

- **1 est toujours dans le réglage** : c'est la déformation réelle (FR-027).
- **Le facteur d'office suit le cas de charge**, pour que chacun se voie. Dès que l'utilisateur en choisit un, il vaut pour tous les cas : il peut alors les comparer à la même échelle.
- **Le facteur est écrit dans la légende**, pas seulement dans le panneau, qui peut être replié. Une capture d'écran ne trompe donc pas.
- **Animation** : deux secondes aller et retour. Elle part de la forme déformée, et s'arrête avec l'étape (FR-028).

**Écarté** : les cibles de déformation de three.js (« morph targets »), qui recopient toute la pièce à chaque changement de cas ; recalculer les points dans la page à chaque image, trop lent ; tourner aussi les normales, alors que l'ombrage ne joue que sur 20 % de la clarté.
