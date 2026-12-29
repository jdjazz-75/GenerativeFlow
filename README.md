# GenerativeFlow

Generative design pour l'impression 3D FDM, à usage personnel, en complément d'Autodesk Fusion.

On dessine un volume de départ dans Fusion, on indique où la pièce est fixée et ce qu'elle porte. GenerativeFlow retire la matière inutile et rend une pièce prête à imprimer en PLA ou PETG.

**État** : projet préparé, aucune feature réalisée. La faisabilité est démontrée par les [prototypes](prototypes/README.md).

## Démarrer le développement

1. Ouvrir ce dossier dans Visual Studio Code et lancer Claude Code
2. Lire la [feuille de route](docs/feuille-de-route.md)
3. Ouvrir [features/001-socle-application/speckit.md](features/001-socle-application/speckit.md) et copier les commandes une à une

Prérequis, déjà présents sur le PC de développement : Python 3.13, Node.js 22, Git, Spec Kit 1.5.

## Documents

- [Étude technique](docs/etude-technique.md) : moteurs choisis, formats de fichiers, mesures, risques
- [Feuille de route](docs/feuille-de-route.md) : features, jalons, méthode
- [Contexte commun](features/000-general/features.md) : parcours, vocabulaire, ergonomie, couleurs
- [Constitution](.specify/memory/constitution.md) : règles obligatoires et pile technique

## Avertissement

Les résistances calculées sont indicatives. Ne pas utiliser pour une pièce dont la rupture mettrait quelqu'un en danger.
