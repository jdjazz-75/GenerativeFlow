# Feature 011 — Finitions et confort

Contexte commun : `features/000-general/features.md`

## Objet

- Rendre l'application agréable au quotidien, une fois le parcours complet éprouvé sur de vraies pièces

À relire avant de commencer : l'usage réel aura fait apparaître d'autres priorités.

## Remplacer le modèle STEP

Règles :
- Après une retouche dans Fusion, « Remplacer le modèle » charge le nouveau STEP dans le même projet
- Les zones, fixations et efforts sont rattachés aux faces équivalentes
- Les faces non retrouvées sont listées, et l'utilisateur les désigne à nouveau
- L'ancienne version reste disponible jusqu'à validation

## Exemples et prise en main

Règles :
- Trois projets d'exemple : équerre murale, crochet, support de tablette
- Visite guidée de 5 étapes au premier lancement, que l'on peut passer et relancer
- Aide contextuelle courte sur chaque outil

## Raccourcis clavier

Règles :
- Raccourcis pour les étapes, les vues, l'affichage et les outils principaux
- La touche `?` affiche la liste
- Aucun conflit avec les raccourcis du navigateur

## Fiche de résultat

Règles :
- Export d'une page HTML autonome : images de la pièce, réglages, masse, coefficient de sécurité, hypothèses
- Lisible hors ligne, imprimable en A4

## Entretien

Règles :
- Espace disque utilisé par projet, et bouton pour purger les anciens résultats
- Script de mise à jour qui préserve les projets et les réglages
- Raccourci Windows avec icône, créé par l'installation

## Critères d'acceptation

- Déplacer un perçage de 5 mm dans Fusion puis remplacer le modèle conserve au moins 90 % des affectations
- Un nouvel utilisateur obtient une première pièce exportée en moins de 10 minutes, avec un exemple
- Une mise à jour ne modifie aucun projet

## Hors périmètre

- Fenêtre de bureau dédiée, installateur
- STEP à surfaces lisses (NURBS) : possible feature 012, expérimentale
