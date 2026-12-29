# GenerativeFlow — Contexte commun

Ce document n'est pas une feature à réaliser. C'est le contexte que chaque feature réutilise.
Les règles obligatoires sont dans `.specify/memory/constitution.md`.

## Objet

- Obtenir une pièce plus légère et assez solide à partir d'un volume dessiné dans Fusion, puis l'imprimer en FDM
- Remplacer, pour un usage personnel, le Generative Design absent de la version gratuite de Fusion

## Parcours type

1. Dans Fusion : dessiner le **volume de départ** (l'encombrement maximal, avec ses perçages) et l'exporter en STEP
2. **Modèle** : importer le STEP dans GenerativeFlow
3. **Étude** : choisir la matière, les faces conservées, les fixations et les efforts
4. **Calcul** : choisir la qualité selon la durée estimée, puis lancer
5. **Résultat** : examiner la forme, sa masse et sa résistance indicative
6. **Export** : 3MF vers le slicer, ou STEP allégé vers Fusion

## Vocabulaire

| Français | Anglais (interface et code) | Sens |
|---|---|---|
| Projet | Project | Un modèle STEP et ses études, dans un dossier |
| Volume de départ | Design space | La matière dans laquelle l'optimisation peut creuser |
| Zone conservée | Preserved region | Matière toujours gardée, à la cote exacte |
| Zone interdite | Obstacle region | Espace où aucune matière n'est permise |
| Fixation | Support | Face immobile (vissée, collée, posée) |
| Effort | Load | Force appliquée sur une face |
| Cas de charge | Load case | Ensemble d'efforts qui agissent en même temps |
| Étude | Study | Matière, zones, fixations, cas de charge et objectif |
| Masse visée | Target mass | Part du volume de départ à garder, en % |
| Variante | Variant | Un résultat parmi plusieurs réglages comparés |
| Voxel | Voxel | Petit cube de calcul ; sa taille fixe la finesse de la forme |

## Ergonomie

Disposition inspirée de Fusion :

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ GenerativeFlow   Projet ▾        ↶ ↷                    FR/EN   ☾   ⚙    │  barre d'application
├──────────────────────────────────────────────────────────────────────────┤
│  Modèle  │  Étude  │  Calcul  │  Résultat  │  Export                     │  étapes
│  [outils de l'étape active, sous forme d'icônes avec libellé]            │  ruban
├───────────────┬──────────────────────────────────────────┬───────────────┤
│ Navigateur    │                                   ┌────┐ │ Propriétés    │
│ ▾ Modèle      │                                   │Cube│ │ de l'élément  │
│ ▾ Étude 1     │              Vue 3D               └────┘ │ sélectionné   │
│   ▸ Matière   │                                          │ ou de l'outil │
│   ▸ Conservé  │                                          │ en cours      │
│   ▸ Fixations │                                          │               │
│   ▸ Efforts   │            [barre de navigation]         │               │
├───────────────┴──────────────────────────────────────────┴───────────────┤
│ État · unités · dimensions de la sélection · progression du calcul       │  barre d'état
└──────────────────────────────────────────────────────────────────────────┘
```

- Une étape inaccessible est grisée, et son infobulle dit ce qui manque
- Le navigateur affiche l'arbre du projet : œil pour montrer ou masquer, clic pour sélectionner, double-clic pour modifier
- Un outil s'ouvre dans le panneau de droite avec **OK** et **Annuler** ; Entrée valide, Échap annule
- Le clic droit dans la vue 3D propose les actions utiles à l'élément sous le curseur
- La vue 3D n'est jamais recouverte par une fenêtre modale pendant un calcul

Navigation 3D (réglages par défaut de Fusion) :

- Molette : zoom vers le curseur
- Bouton du milieu : déplacer
- Maj + bouton du milieu : tourner
- Double-clic du milieu, ou F6 : cadrer tout
- Cube de vue en haut à droite : clic sur une face, une arête ou un coin pour s'orienter ; glisser le cube pour tourner

Sélection : survol en surbrillance, clic pour choisir, Ctrl + clic pour ajouter ou retirer, Échap pour vider.

## Charte graphique

- Sobre et dense comme un logiciel de CAO, sans décoration
- Thème clair par défaut, thème sombre disponible
- Une seule couleur d'accent, un bleu, pour les actions principales et la sélection
- Icônes Lucide ; police système (Segoe UI)
- Les couleurs de zones ne servent à rien d'autre :

| Rôle | Couleur |
|---|---|
| Zone conservée | Vert `#3FA34D` |
| Zone interdite | Rouge `#D64545` |
| Fixation | Violet `#7A5CC7`, symbole cadenas |
| Effort | Orange `#E08A1E`, flèche dans le sens de la force |
| Sélection et accent | Bleu `#1F78C8` |
| Matière neutre | Gris `#B8BEC6` |

- Une couleur est toujours doublée d'une icône ou d'un libellé (accessibilité)

## Règles générales

- Interface en français et en anglais, français par défaut ; le choix est mémorisé
- Nombres au format de la langue (1,5 en français, 1.5 en anglais) ; les deux séparateurs sont acceptés à la saisie
- Longueurs en mm, forces en N ou kg, masses en g, contraintes en MPa
- Aucun identifiant technique n'est affiché à l'écran
- Enregistrement automatique ; l'utilisateur ne perd jamais plus de quelques secondes de travail

## Hors périmètre du projet

- Dessin ou modification de pièces (c'est le rôle de Fusion)
- Découpe en couches et pilotage d'imprimante (c'est le rôle du slicer)
- Assemblages, contacts, fatigue, grandes déformations, thermique
- Pièces dont la rupture mettrait quelqu'un en danger
- Usage à plusieurs, comptes, cloud
