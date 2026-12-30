# Recherche : Import STEP et visualisation

Mesures faites le 2026-12-29 sur la machine de référence, avec build123d 0.15.0 et nanocct 8.0.2.2 (OpenCASCADE 8.0.2).

## R1. Lire le fichier et reconnaître un fichier illisible

- **Décision** : deux temps, dans le processus de calcul. D'abord `STEPControl_Reader.ReadFile`, qui donne l'état du fichier et son unité. Ensuite `build123d.import_step`, qui donne les solides, leur nom et leur position.
- **Pourquoi** : constaté, `import_step` ne lève aucune erreur sur un fichier vide, tronqué ou qui n'est pas du STEP. Il rend un ensemble vide, impossible à distinguer d'un fichier sans solide. La première lecture rend un code d'échec clair.
- **Coût** : 0,002 s pour 15 faces, 0,09 s pour 490 faces.
- **Attention** : interroger l'unité d'un fichier dont la lecture a échoué fait planter le noyau. L'état est testé avant tout autre appel.
- **Lecture sans fin** : quand un fichier abîmé définit deux fois le même numéro (`#123=`), ce que la norme interdit, le noyau boucle parfois sans fin. Mesuré : 3 lectures sur 1 179 pour ces fichiers, aucune sur 2 191 pour les autres. Les numéros sont donc contrôlés avant de confier le fichier au noyau, sans compter les textes ni les commentaires. Coût : 0,16 s pour 10 Mo.
- **Fichier en partie abîmé** : le noyau lit ce qu'il peut. S'il ne reste aucun solide fermé, le message évoque les trois causes possibles : surfaces, esquisse, fichier abîmé.
- **Fichier abîmé qui donne quand même un solide fermé** : une seule ligne perdue ou altérée suffit à fausser l'aire d'une face, donc le volume, sans aucune erreur du noyau. Chaque face est mesurée deux fois, par le calcul exact et par ses triangles. Si les deux diffèrent de plus de 10 %, ou si l'aire est nulle ou négative, le fichier est refusé comme illisible. Pièces saines : 2,7 % d'écart au plus sur 52 essais, congés de 0,02 mm et vraies pièces de Fusion compris. Fichiers abîmés aux mesures fausses : 15 % au moins. Coût : 14 ms pour 490 faces.
- **Fichier abîmé affiché avec un trou** : une arête perdue peut laisser toutes les mesures justes, mais ôter un coin à une face affichée. Constaté sur l'équerre : 7,4 % de l'aire, sous le seuil de 10 %. Une pièce dont le maillage n'est pas fermé est donc refusée comme illisible. Deux faces voisines partagent exactement les mêmes points, vérifié au bit près sur 52 pièces saines : il n'y a rien à arrondir. Coût : 30 ms pour 490 faces.
- **Résultat** : sur 1 311 fichiers abîmés, aucune pièce acceptée n'a de trou, ni un maillage dont le volume s'écarte de plus de 1 % de la mesure exacte.
- **Ce qui n'est pas refusé** : une face laissée sans triangle, car c'est l'affichage qui échoue et non le fichier ; un écart que la tolérance de 0,05 mm explique, sur une bande très étroite ; un fichier abîmé qui décrit une autre pièce valable, impossible à reconnaître.

## R2. Aucun texte du noyau dans la console

- **Décision** : retirer l'imprimante du messager d'OpenCASCADE dès le chargement de `engine/geometry`.
- **Pourquoi** : le noyau écrit ses erreurs de syntaxe sur la sortie standard. Le projet l'interdit : un clic dans la fenêtre de commande y bloque toute écriture, donc le processus (feature 001, R4). Un test lance un import de fichier corrompu et vérifie que rien ne sort.

## R3. Solide fermé

- **Décision** : un solide est retenu si toutes ses coques sont fermées et si son volume dépasse 1e-6 mm × son aire. Le contrôle de validité du noyau ne sert pas à refuser.
- **Pourquoi** : ce contrôle déclare invalides des pièces utilisables. Constaté sur une pièce aux cylindres découpés, au volume pourtant exact.
- **Pourquoi ce seuil** : deux surfaces fermées posées l'une sur l'autre passent pour un solide, avec un volume de 4e-12 mm³ dû au seul bruit d'arrondi. Volume ÷ aire donne la moitié de l'épaisseur d'une tôle : 0,005 mm pour une tôle de 0,01 mm, qui reste acceptée.
- **Reste du fichier** : surfaces, courbes isolées et solides ouverts sont ignorés, et la pièce porte l'indication `has_ignored_shapes`. Un fichier abîmé peut perdre ainsi un solide entier : le message conseille donc de l'exporter de nouveau s'il manque une partie de la pièce.
- **Noms** : celui du composant qui contient le solide. L'interface numérote les solides sans nom.

## R4. Unité

- **Décision** : le noyau convertit en mm. L'unité déclarée est lue à part, parmi mm, cm, m, pouce, pied et micromètre.
- **Correction** : l'utilisateur choisit l'unité réelle du dessin. Facteur = unité choisie ÷ unité déclarée. Le solide est agrandi avant l'analyse et la tessellation.
- **Pourquoi** : agrandir un maillage déjà fait multiplierait son écart. Une pièce de 0,5 mm maillée à 0,05 mm près, puis agrandie 1000 fois, serait fausse de 50 mm. Vérifié : un agrandissement uniforme garde les cylindres et l'ordre des faces.
- **Unité inconnue**, ou plusieurs unités dans le fichier : l'avertissement s'affiche sans proposer de correction, car le facteur serait deviné.

## R5. Tessellation

- **Décision** : `BRepMesh_IncrementalMesh`, 0,05 mm et 0,2 rad, algorithme par défaut. **Delabella** sert seulement aux faces planes de plus de 50 arêtes, et son résultat est contrôlé : si l'aire des triangles n'est pas celle de la face, l'algorithme par défaut la refait. Normales calculées sur la surface exacte.
- **Pourquoi** : une plaque de 484 perçages contient deux faces planes à 484 contours. L'algorithme par défaut y passe un temps quadratique.
- **Face oubliée** : une face laissée sans triangle est refaite après avoir arrondi à 1e-10 les courbes de ses arêtes, vues sur la surface dépliée. Fusion n'écrit pas ces courbes ; le noyau les recalcule à la lecture, avec du bruit. Sur une vraie pièce, une couture inclinée de 5e-16 suffisait pour que le mailleur abandonne le cône d'un chanfrein, sans erreur, avec tous ses algorithmes. Les autres faces ne bougent pas, et le maillage reste fermé. Coût du contrôle : 2 ms pour 490 faces.
- **Plusieurs cœurs** : le noyau maille une face par fil, et les faces planes très percées ensemble. 490 faces : 0,45 s au lieu de 1,2 s. Le maillage est identique au bit près, comparé sur 11 solides, puis sur 119 répétitions. Deux fils restent libres pour le reste du PC : sans limite, le noyau les prend tous.
- **Écarté** : Delabella pour toute la pièce. Sur la chape de test, il laisse deux faces planes sans aucun triangle, et n'annonce aucune erreur.

| Pièce | Algorithme | Durée | Triangles | Écart de volume | Arêtes ouvertes |
|---|---|---|---|---|---|
| 490 faces | par défaut | 6,94 s | 123 916 | 0,02 % | 0 |
| 490 faces | par défaut, 14 fils | 3,61 s | 123 916 | 0,02 % | 0 |
| 490 faces | Delabella | 0,64 s | 123 916 | 0,02 % | 0 |
| Congés, 25 faces | Delabella | 0,01 s | 2 960 | 0,01 % | 0 |

- **Normales** : une moyenne des triangles voisins ferait apparaître une ligne entre deux demi-cylindres. Le noyau les calcule sur la surface.
- **Volume affiché** : intégrale exacte du solide, jamais celle du maillage.
- **Positions** : simple précision, relatives au centre de la pièce, lui-même transmis en double précision. Une pièce loin de l'origine reste nette.
- **Durée totale**, de l'envoi du fichier à l'affichage : 1,8 s pour 490 faces et 0,6 s pour 200 faces.
- **Chargement du noyau CAO** : 1,6 s, autrefois payées par la première pièce importée. 490 faces demandaient alors de 3,9 à 5,4 s selon la vitesse du PC ce jour-là, pour une limite de 5 s (SC-002). Le processus de calcul charge maintenant le moteur dès son lancement, avant de se déclarer prêt. Un import demandé pendant ce temps attend en file, et s'annule aussitôt. Dans ce pire cas, juste après un lancement ou un arrêt forcé du processus : 3,6 à 3,9 s, et 4,6 s quand le PC tourne au ralenti. Avant le maillage sur plusieurs cœurs, ce ralenti menait à 5,4 s.
- **Au-delà du besoin** : 2 031 faces demandent 16 s, avec progression et annulation.

## R6. Numéro et signature des faces

- **Décision** : le numéro d'une face est son rang dans le parcours du solide par le noyau. Chaque face porte aussi son type, son aire, son centre et sa direction (normale d'un plan, axe d'un cylindre).
- **Pourquoi** : vérifié, l'ordre est le même entre deux processus pour un même fichier. La signature servira à la feature 011, quand le fichier aura changé.

## R7. Perçages

- **Décision** :
  1. garder les faces cylindriques dont la normale sortante pointe vers l'axe (matière à l'extérieur) ;
  2. réunir celles de même axe et de même rayon dont les étendues le long de l'axe se touchent ;
  3. garder un groupe si ses faces couvrent ensemble 360° autour de l'axe.
- **Pourquoi** : le point 2 réunit les demi-cylindres et sépare les deux bras d'une chape. Le point 3 écarte congés creux et bouts de rainure.
- **Tolérances** : 0,001 mm sur le rayon et l'axe, 0,01 mm le long de l'axe, 1° sur l'angle.
- **Conséquence** : un trou lamé donne deux perçages alignés, un trou fraisé un seul, comme décidé dans la spec.
- **Limite** : un cylindre exporté comme surface libre (NURBS) n'est pas reconnu. Fusion écrit de vrais cylindres.

## R8. Faces tangentes

- **Décision** : pour chaque arête commune à deux faces, comparer les deux normales sorties de la surface exacte en trois points. Tangence si l'écart reste sous 1°. La liste des voisines tangentes est calculée à l'import ; l'extension de proche en proche se fait dans l'interface.
- **Pourquoi** : trois points, parce qu'une arête peut être vive à une seule extrémité. L'interface répond aussitôt, même si le moteur est arrêté.
- **Points choisis** : à 5, 50 et 95 % de l'arête. Pas aux extrémités, où une surface peut ne pas avoir de normale. Sans normale, l'arête est dite vive : mieux vaut oublier une face que d'en ajouter une fausse.
- **Seuil vérifié sur quatre pièces de Fusion** : les congés approchés s'écartent de 0,4° au plus, et l'écart suivant dépasse 4°. Un cas réel (`ukulele.step`) est lisse à un bout et ouvert de 4,2° à l'autre.
- **Coût** : environ 20 ms pour 490 faces.
- **Actions** : grisées avec leur raison quand il n'y a rien à ajouter, ce qui répond à la fois à FR-028 et au cas « aucune voisine tangente ». Un perçage atteint par l'extension est pris en entier.
- **Clic droit** : comme dans Windows, il prend l'élément sous le curseur s'il n'est pas déjà sélectionné, puis ouvre le menu. Le menu se ferme dès que la vue bouge ou que la sélection change.
- **À savoir** : sur une pièce très arrondie, l'extension peut prendre presque tout l'extérieur (123 faces sur 127 pour `ukulele.step`). C'est le sens de « de proche en proche ».

## R9. Arêtes affichées

- **Décision** : les arêtes du maillage du noyau, en segments. Les coutures sont omises : arête dont les deux côtés sont la même face, ou deux faces d'une même surface de révolution (cylindre, cône, sphère, tore).
- **Pourquoi** : Fusion ne montre pas ces coutures, qui viennent seulement du format STEP.

## R10. Transfert et dossier de séance

- **Décision** : un dossier par import, `session/<id>/`, avec `source.step`, `mesh.bin` et `description.json`. Le résultat du traitement transmis par le flux d'événements reste minuscule.
- **Pourquoi** : l'état complet du traitement part au moins une fois par seconde vers chaque onglet ; il ne doit pas contenir le maillage. Un fichier évite aussi de faire passer des dizaines de mégaoctets par le canal du processus.
- **Envoi du fichier** : corps binaire brut, nom dans l'adresse. Écrit au fil de l'eau, 200 Mo au plus. Un fichier refusé est reçu jusqu'au bout, sans être gardé : un navigateur qui envoie encore ne lit pas la réponse, et annoncerait un moteur arrêté. Extension contrôlée par l'interface et par l'API.
- **Écarté** : formulaire `multipart` (une dépendance de plus pour un seul fichier) ; chemin du fichier sur le disque (un navigateur ne le donne pas).

## R11. Pièce en cours

- **Décision** : `JobManager.submit` reçoit une fonction appelée à la fin du traitement, sous son verrou, juste avant que l'état final soit visible. Succès : la pièce est installée et `model_revision` augmente. Sinon : le dossier de l'import est effacé et rien ne change.
- **Pourquoi** : une page qui voit « terminé » doit trouver la nouvelle pièce. Et un import annulé au dernier moment ne doit pas s'installer.
- **Onglets** : un choix de solide ou une correction d'unité porte l'identifiant de la pièce affichée. S'il ne correspond plus, la demande est refusée (`model_changed`).
- **Redémarrage du moteur** : la séance est vidée. La pièce reste visible tant que le moteur est arrêté, puis disparaît à son retour. La feature 003 règlera ce point.

## R12. Annulation pendant la lecture

- **Décision** : aucun ajout. La lecture est un seul appel au noyau et n'écoute pas l'annulation ; le socle arrête alors le processus de force après 1,5 s.
- **Conséquence** : le processus suivant recharge build123d (1,6 s), sans attendre la demande. Progression affichée par étapes : lecture, analyse, maillage.

## R13. Affichage et surbrillance

- **Décision** : une géométrie fusionnée, une couleur par sommet. Survoler ou sélectionner réécrit les couleurs de la plage concernée, et seule cette partie est renvoyée à la carte graphique.
- **Pourquoi** : les sommets ne sont jamais partagés entre deux faces, donc une plage de sommets suffit. Aucun programme graphique à écrire, et le changement de thème suit le même chemin.
- **Désignation** : le perçage entier, ou la face seule. Les numéros choisis portent l'identifiant de la pièce : une nouvelle pièce repart sans sélection, sans rien avoir à vider.
- **Échap** : une étape à la fois. Quitte d'abord le mode de navigation, puis vide la sélection. Pendant le choix d'un solide : quitte d'abord le mode de navigation, puis renonce au choix.
- **Mesuré** avec 500 000 triangles en 500 faces : 60 images/s en tournant la vue, surbrillance affichée en 33 ms, 34 ms au pire.
- **Face sous le curseur** : three-mesh-bvh en mode `indirect`. Par défaut, il réordonne les triangles, ce qui casserait la table des plages. La face est trouvée par recherche dichotomique.
- **Transparent** : matériau translucide, arêtes visibles. Le clic prend toujours la face la plus proche.
- **Lumière** : attachée à la caméra, pour qu'aucune face ne soit noire. Placée hors du repère de la pièce : une lumière directionnelle vise l'origine du monde.
- **Position** : la pièce garde ses coordonnées de Fusion par rapport à la grille.

## R14. Plan de coupe

- **Décision** : plan de découpe de three.js, et matière tranchée dessinée grâce au tampon « stencil » : les faces arrière ajoutent 1, les faces avant retirent 1, le plan est peint où il reste quelque chose.
- **Pourquoi** : le maillage est étanche, condition de cette méthode. Rien à recalculer quand le plan bouge.
- **Sélection** : les impacts du côté masqué sont ignorés. Si le premier impact visible est l'arrière d'une face, le curseur est sur la matière tranchée : rien n'est désigné.
- **Plan posé sur une face** : le plan réel est décalé de 1/100 000 de la pièce vers le côté masqué, et la face reste entière. Sans décalage, des milliers de pixels scintillent. À 1/1 000 000, les défauts réapparaissent de loin. À 1/10 000, une coupe au ras d'un perçage l'ouvre d'une fente visible.
- **Côté masqué** : celui de la caméra, à l'activation et à chaque changement d'axe, pour voir tout de suite l'intérieur.
- **Positions** : de 200 à 2 000 crans selon la taille, en nombres ronds, et les deux bouts exacts de la pièce.
- **Réglages** : dans le panneau Propriétés, entre la pièce et la sélection, car on sélectionne pendant que le plan est actif. Une autre pièce repart entière.
- **Mesuré** avec 500 000 triangles : 60 images/s en tournant la vue, plan déplacé en 33 ms, 35 ms au pire.
- **Écarté** : découpe du maillage par le moteur, avec un aller-retour à chaque mouvement.

## R15. Cadrage

- **Décision** : `CameraController` reçoit la sphère du contenu. Les distances minimale et maximale suivent la taille de la pièce, pour des pièces de 0,1 mm à 10 m.

## R16. Tests

- **Pièces** : `tests/fixtures/make_parts.py` écrit les fichiers STEP dans un dossier temporaire, une fois par session de tests. Demi-cylindres obtenus par `ShapeUpgrade_ShapeDivideAngle`, comme dans les fichiers de Fusion.
- **Rapidité** : le moteur se teste par appel direct. Un petit nombre de tests passe par le vrai processus de calcul.
- **e2e** : les mêmes pièces sont générées avant les parcours. Un point de la pièce est converti en pixels à partir de la caméra, déjà exposée par la vue.
- **Durées** : les parcours qui mesurent une durée portent `@alone` et passent en dernier, un par un. Mesurés pendant que deux autres parcours occupaient le processeur, ils dépassaient la limite sans que l'application soit en cause.
