# Feature 003 — Projets et matériaux

Contexte commun : `features/000-general/features.md`

## Objet

- Retrouver son travail d'une séance à l'autre sans y penser
- Disposer d'une petite bibliothèque de matières d'impression, modifiable

## Projets

Point d'accès : écran d'accueil au lancement, et menu « Projet » de la barre d'application

Champs :
- Nom (obligatoire, unique, valable comme nom de dossier Windows)
- Note (facultative)
- Date de dernière modification, vignette de la pièce

Règles :
- Importer un STEP sans projet ouvert crée un projet du même nom
- Un projet est un dossier autonome dans `Documents\GenerativeFlow` ; l'emplacement est réglable
- Le STEP d'origine est copié dans le projet : déplacer ou supprimer l'original ne change rien
- Enregistrement automatique après chaque modification ; la barre d'état indique « Enregistré »
- L'accueil liste les projets, du plus récent au plus ancien, avec leur vignette
- Actions : ouvrir, renommer, dupliquer, ouvrir le dossier, supprimer
- Supprimer envoie le dossier dans la corbeille Windows, après confirmation
- Un dossier de projet copié depuis un autre PC s'ouvre normalement
- Un projet endommagé reste listé avec une explication, et n'empêche pas d'ouvrir les autres
- Un projet créé avec une version antérieure s'ouvre et se met à jour, en gardant une copie de l'ancien fichier

## Annuler et rétablir

Règles :
- Ctrl + Z et Ctrl + Y agissent sur les modifications de l'étude, sur au moins 50 actions
- L'historique est propre à la séance en cours

## Matériaux

Point d'accès : icône des paramètres, « Matériaux »

Champs :
- Nom (obligatoire, unique)
- Module d'élasticité (MPa)
- Coefficient de Poisson
- Résistance à la traction dans le plan des couches (MPa)
- Résistance entre couches, en % de la précédente
- Masse volumique (g/cm³)
- Note

Valeurs de départ (indicatives, à remplacer par la fiche technique du filament) :

| Matière | Module | Poisson | Résistance | Entre couches | Masse volumique |
|---|---|---|---|---|---|
| PLA | 3000 | 0,35 | 45 | 55 % | 1,24 |
| PETG | 1900 | 0,38 | 40 | 60 % | 1,27 |

Règles :
- PLA et PETG sont fournis ; on peut les modifier, les dupliquer et revenir aux valeurs de départ
- L'utilisateur peut créer ses propres matières
- Des bornes de plausibilité signalent une erreur d'unité probable (module de 3 au lieu de 3000)
- Le projet garde une copie des valeurs utilisées : modifier la bibliothèque ne change pas une étude existante sans le demander

## Critères d'acceptation

- Fermer brutalement l'application fait perdre au plus 5 secondes de travail
- Copier un dossier de projet ailleurs puis l'ouvrir donne le même contenu
- L'accueil s'affiche en moins de 2 s avec 100 projets

## Hors périmètre

- Synchronisation, partage, historique des versions d'un projet
- Import de fiches matières
