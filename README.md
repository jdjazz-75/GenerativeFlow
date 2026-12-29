# GenerativeFlow

![GenerativeFlow : une pièce allégée pour l'impression 3D](docs/images/splash-generativeflow.png)

Generative design pour l'impression 3D FDM, à usage personnel, en complément d'Autodesk Fusion.

On dessine un volume de départ dans Fusion, on indique où la pièce est fixée et ce qu'elle porte. GenerativeFlow retire la matière inutile et rend une pièce prête à imprimer en PLA ou PETG.

**État** : feature 001 réalisée. L'application se lance, affiche la vue 3D et suit un traitement long, mais elle n'importe pas encore de pièce : c'est l'objet de la feature 002. La faisabilité du calcul est démontrée par les [prototypes](prototypes/README.md).

## Utiliser

Il faut Windows 11, Python 3.13, Node.js 22.13 ou plus, et Edge, Chrome ou Firefox à jour.

1. **Installer** : double-cliquer sur `install.bat`. À refaire seulement si l'application le demande.
2. **Lancer** : double-cliquer sur `start.bat`. Le navigateur s'ouvre sur `http://127.0.0.1:8421`, ou sur un port voisin si celui-ci est pris. L'écran d'accueil dure 5 s ; un clic ou une touche le ferme.
3. **Arrêter** : fermer la fenêtre de commande. Fermer seulement l'onglet laisse l'application tourner.

Tout reste sur ce PC. La langue, le thème, la taille des panneaux et le journal sont dans `%LOCALAPPDATA%\GenerativeFlow`. En cas de problème, le journal s'ouvre depuis « À propos ».

## Poursuivre le développement

1. Ouvrir ce dossier dans Visual Studio Code et lancer Claude Code
2. Lire la [feuille de route](docs/feuille-de-route.md)
3. Ouvrir le `speckit.md` de la prochaine feature, [002-import-step-visualisation](features/002-import-step-visualisation/speckit.md), et copier les commandes une à une

Il faut en plus Git et Spec Kit 1.5. Les commandes de test et de développement sont dans [CLAUDE.md](CLAUDE.md).

## Documents

- [Étude technique](docs/etude-technique.md) : moteurs choisis, formats de fichiers, mesures, risques
- [Feuille de route](docs/feuille-de-route.md) : features, jalons, méthode
- [Contexte commun](features/000-general/features.md) : parcours, vocabulaire, ergonomie, couleurs
- [Constitution](.specify/memory/constitution.md) : règles obligatoires et pile technique

## Avertissement

Les résistances calculées sont indicatives. Ne pas utiliser pour une pièce dont la rupture mettrait quelqu'un en danger.
