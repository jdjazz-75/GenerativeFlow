# GenerativeFlow

![GenerativeFlow : une pièce allégée pour l'impression 3D](docs/images/splash-generativeflow.png)

Generative design pour l'impression 3D FDM, à usage personnel, en complément d'Autodesk Fusion.

On dessine un volume de départ dans Fusion, on indique où la pièce est fixée et ce qu'elle porte. GenerativeFlow retire la matière inutile et rend une pièce prête à imprimer en PLA ou PETG.

**État** : features 001 à 005 réalisées. On importe une pièce STEP, on l'examine en 3D, puis on décrit son étude : fixations, efforts, matière à garder, espace à laisser libre, masse visée. L'application montre ensuite comment la pièce pleine se déforme et où elle travaille. Tout est enregistré dans un projet. La forme optimisée arrive avec la feature 006 ; sa faisabilité est démontrée par les [prototypes](prototypes/README.md).

## Utiliser

Il faut Windows 11, Python 3.13, Node.js 22.13 ou plus, et Edge, Chrome ou Firefox à jour.

1. **Installer** : double-cliquer sur `install.bat`. À refaire seulement si l'application le demande.
2. **Lancer** : double-cliquer sur `start.bat`. Le navigateur s'ouvre sur `http://127.0.0.1:8421`, ou sur un port voisin si celui-ci est pris. L'écran d'accueil dure 5 s ; un clic ou une touche le ferme.
3. **Arrêter** : fermer la fenêtre de commande. Fermer seulement l'onglet laisse l'application tourner.

### Regarder une pièce

1. Dans Fusion, exporter le corps en STEP. Un STL ou un 3MF ne contient que des triangles : il est refusé.
2. Cliquer sur « Importer un STEP », ou déposer le fichier dans la vue 3D. Le fichier d'origine n'est jamais modifié.
3. Naviguer comme dans Fusion : molette pour zoomer, bouton du milieu pour déplacer, Maj + milieu pour tourner.
4. Cliquer sur une face ou un perçage pour lire son aire ou son diamètre. Ctrl + clic en ajoute, Échap enlève tout, le clic droit étend aux perçages semblables ou aux faces tangentes.
5. « Plan de coupe » montre l'intérieur, selon X, Y ou Z.

### Retrouver son travail

1. Chaque import crée un projet, qui porte le nom du fichier. Il n'y a rien à enregistrer : la barre du bas indique « Enregistré ».
2. « Projet », puis « Revenir à l'accueil », montre tous les projets. Un clic en ouvre un.
3. Le menu « ⋮ » d'un projet sert à le renommer, le dupliquer, ouvrir son dossier ou le supprimer. Un projet supprimé va dans la corbeille de Windows.
4. Ctrl + Z annule un changement de l'étude, Ctrl + Y le rétablit.

Les projets sont dans `Documents\GenerativeFlow`, un dossier par projet. Copier un dossier suffit pour le sauvegarder ou l'emporter sur un autre PC. L'emplacement se change dans « Réglages », « Emplacement des projets… » : c'est utile si Windows empêche l'application d'écrire dans les Documents.

### Décrire l'étude

À l'étape Étude, un outil du ruban s'utilise ainsi : choisir des faces ou des perçages, remplir le panneau de droite, valider avec Entrée. Échap abandonne.

| Outil | À quoi il sert |
|---|---|
| Fixation | Dit où la pièce est tenue. « Fixe » bloque tout ; « Appui glissant » laisse la pièce glisser le long de la face |
| Effort | Une force en kg ou en N, répartie sur les faces choisies. Le sens se règle dans le panneau |
| Cas de charge | Une situation à part : le poids, un choc latéral… Les efforts d'un même cas agissent ensemble |
| Zone conservée | Matière que le calcul n'enlèvera pas. Autour des fixations et des efforts, 3 mm le sont déjà |
| Zone interdite | Espace à laisser libre, comme le passage d'un tournevis : un cylindre dans l'axe d'un perçage, ou une boîte |

1. « Contrôle avant calcul », en bas à gauche, liste ce qui manque. Un clic sur une ligne ouvre l'outil qui corrige.
2. La masse visée et la matière se règlent dans le panneau de droite.
3. Pour essayer une autre idée, dupliquer l'étude dans le Navigateur : la première ne change pas.

### Régler sa matière

Chaque étude a sa matière, choisie dans le panneau de droite. « Réglages », « Matériaux… » contient le PLA, le PETG et ceux qu'on ajoute. Leurs valeurs de départ sont indicatives : recopier celles de la fiche technique du filament.

Modifier une matière ne change pas les études existantes. L'étude affichée signale la différence et propose de reprendre les nouvelles valeurs.

### Analyser la pièce pleine

À l'étape Calcul, on voit comment la pièce réagit avant d'en retirer de la matière.

1. Choisir la qualité. Plus elle est fine, plus le calcul est juste et long. Si une paroi est trop mince pour la qualité choisie, l'application la montre et propose celle qui convient.
2. Cliquer sur « Analyser la pièce pleine ». Une petite pièce demande quelques secondes en Standard. Pendant ce temps, on peut tourner autour de la pièce et modifier l'étude ; le calcul s'annule dans la barre du bas.
3. Lire les résultats, un cas de charge à la fois.

| Ce qu'on affiche | Ce que cela dit |
|---|---|
| Déplacement | De combien chaque point bouge, en mm |
| Contrainte (von Mises) | À quel point la matière travaille, à comparer à sa résistance |
| Traction et compression | Où la matière est étirée ou comprimée. Étirée, une pièce imprimée peut s'ouvrir entre deux couches |
| Sonde | Ces trois valeurs au point cliqué |
| Déformée | La pièce pliée par ses efforts, dessinée en plus grand, avec une animation |

- **« Peu fiable »** : tout près d'une fixation ou d'un effort, la contrainte dépend surtout de la finesse du calcul. Elle est montrée à part, et n'entre pas dans le maximum.
- **« Analyse périmée »** : l'étude a changé depuis. Relancer l'analyse pour la mettre à jour.
- **Comparer deux études** : le faire dans la même qualité.

« Vérifier le calcul », dans « À propos », compare le moteur à cinq cas dont la réponse est connue. Cela prend quelques secondes. Au tout premier lancement, le calcul se prépare pendant une minute environ : une analyse lancée aussitôt démarre plus lentement.

### Réglages et journal

Tout reste sur ce PC. La langue, le thème, la taille des panneaux, les matières et le journal sont dans `%LOCALAPPDATA%\GenerativeFlow`. En cas de problème, le journal s'ouvre depuis « À propos ».

## Poursuivre le développement

1. Ouvrir ce dossier dans Visual Studio Code et lancer Claude Code
2. Lire la [feuille de route](docs/feuille-de-route.md)
3. Ouvrir le `speckit.md` de la prochaine feature, [006-optimisation-topologique](features/006-optimisation-topologique/speckit.md), et copier les commandes une à une

Il faut en plus Git et Spec Kit 1.5. Les commandes de test et de développement sont dans [CLAUDE.md](CLAUDE.md).

## Documents

- [Étude technique](docs/etude-technique.md) : moteurs choisis, formats de fichiers, mesures, risques
- [Feuille de route](docs/feuille-de-route.md) : features, jalons, méthode
- [Contexte commun](features/000-general/features.md) : parcours, vocabulaire, ergonomie, couleurs
- [Constitution](.specify/memory/constitution.md) : règles obligatoires et pile technique

## Avertissement

Les résistances calculées sont indicatives. Ne pas utiliser pour une pièce dont la rupture mettrait quelqu'un en danger.
