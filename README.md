# GenerativeFlow

![GenerativeFlow : une pièce allégée pour l'impression 3D](docs/images/splash-generativeflow.png)

Generative design pour l'impression 3D FDM, à usage personnel, en complément d'Autodesk Fusion.

On dessine un volume de départ dans Fusion, on indique où la pièce est fixée et ce qu'elle porte. GenerativeFlow retire la matière inutile et rend une pièce prête à imprimer en PLA ou PETG.

**État** : features 001 et 002 réalisées. On importe une pièce STEP, on l'examine en 3D, coupe comprise, et on sélectionne ses faces et ses perçages. La pièce n'est pas encore enregistrée d'une fois sur l'autre : c'est l'objet de la feature 003. Le calcul arrive avec la 005 ; sa faisabilité est démontrée par les [prototypes](prototypes/README.md).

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

Tout reste sur ce PC. La langue, le thème, la taille des panneaux et le journal sont dans `%LOCALAPPDATA%\GenerativeFlow`. En cas de problème, le journal s'ouvre depuis « À propos ».

## Poursuivre le développement

1. Ouvrir ce dossier dans Visual Studio Code et lancer Claude Code
2. Lire la [feuille de route](docs/feuille-de-route.md)
3. Ouvrir le `speckit.md` de la prochaine feature, [003-projets-materiaux](features/003-projets-materiaux/speckit.md), et copier les commandes une à une

Il faut en plus Git et Spec Kit 1.5. Les commandes de test et de développement sont dans [CLAUDE.md](CLAUDE.md).

## Documents

- [Étude technique](docs/etude-technique.md) : moteurs choisis, formats de fichiers, mesures, risques
- [Feuille de route](docs/feuille-de-route.md) : features, jalons, méthode
- [Contexte commun](features/000-general/features.md) : parcours, vocabulaire, ergonomie, couleurs
- [Constitution](.specify/memory/constitution.md) : règles obligatoires et pile technique

## Avertissement

Les résistances calculées sont indicatives. Ne pas utiliser pour une pièce dont la rupture mettrait quelqu'un en danger.
