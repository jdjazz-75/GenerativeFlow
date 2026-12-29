# Feature 008 — Vérification de la résistance

Contexte commun : `features/000-general/features.md`

## Objet

- Savoir si la forme obtenue risque de casser ou de trop plier, avant de l'imprimer
- Tenir compte de la faiblesse des pièces FDM entre les couches

L'optimisation cherche la rigidité, pas la résistance. Cette vérification est donc nécessaire.

## Vérification

Point d'accès : étape Résultat, bouton « Vérifier la résistance »

Règles :
- Le calcul porte sur la géométrie finale (feature 007), pas sur les voxels de l'optimisation
- Tous les cas de charge sont vérifiés ; le pire est mis en avant
- Choix de la qualité avec durée estimée, comme pour l'optimisation

## Résultats affichés

Champs :
- Coefficient de sécurité indicatif, global et par cas de charge
- Déplacement maximal (mm)
- Emplacement du point le plus faible, avec un bouton pour y cadrer la vue
- Comparaison avec la pièce pleine : masse, déplacement, coefficient

Règles :
- Lecture par niveau, avec couleur et texte :
  - moins de 1 : « Rupture probable »
  - de 1 à 2 : « Trop juste »
  - de 2 à 4 : « Correct pour un usage courant »
  - plus de 4 : « Large, la pièce peut être allégée »
- Carte de couleurs du coefficient de sécurité sur la pièce
- Les pics isolés au bord des fixations et des efforts sont écartés du chiffre global, et cela est indiqué
- Un bouton propose l'action logique : « Relancer avec 40 % de masse » si c'est trop juste, « avec 20 % » si c'est large

## Réalité de l'impression

Champs :
- Sens d'impression (la direction verticale sur le plateau) : ±X, ±Y ou ±Z
- Part de matière réellement déposée : pièce pleine (par défaut), ou périmètres et remplissage

Règles :
- La traction perpendiculaire aux couches est comparée à la résistance entre couches de la matière
- Le sens d'impression le plus favorable à la résistance est suggéré
- Le remplissage partiel réduit la résistance par un coefficient prudent, expliqué à l'écran
- Conseil affiché : ces pièces ont des bras fins, imprimez avec au moins 4 périmètres et un remplissage élevé

## Honnêteté du chiffre

Règles :
- Le mot « indicatif » accompagne toujours le coefficient
- Une info-bulle liste les hypothèses : matière, sens d'impression, efforts statiques, pas de choc, de chaleur ni de vieillissement
- Rappel : ne pas utiliser pour une pièce dont la rupture mettrait quelqu'un en danger

## Critères d'acceptation

- Barre en traction : coefficient à moins de 5 % du calcul à la main
- Doubler l'effort divise le coefficient par deux
- Une barre tirée perpendiculairement aux couches a un coefficient réduit du taux « entre couches » de la matière
- Une forme volontairement trop fine est classée « Rupture probable »

## Hors périmètre

- Optimisation directement pilotée par la contrainte
- Flambage, chocs, fatigue, fluage, température
