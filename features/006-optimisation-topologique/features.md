# Feature 006 — Optimisation topologique

Contexte commun : `features/000-general/features.md`

## Objet

- Trouver la forme la plus rigide possible pour la masse visée, sous tous les cas de charge à la fois
- Laisser l'utilisateur arbitrer entre finesse et durée, en connaissance de cause

## Choix de la qualité au lancement

Point d'accès : étape Calcul, bouton « Générer »

Le panneau propose quatre qualités. Pour chacune, il affiche la **durée estimée**, la taille de voxel en mm et le plus petit détail possible :

| Qualité | Voxels visés | Usage |
|---|---|---|
| Aperçu | environ 25 000 | Vérifier que l'étude est bien posée |
| Standard | environ 100 000 | Usage courant (choix par défaut) |
| Fin | environ 250 000 | Pièce finale |
| Très fin | environ 1 000 000 | Grande pièce, ou bras fins |

Règles :
- La durée estimée tient compte de la pièce, du nombre de cas de charge et de la vitesse mesurée sur ce PC
- La durée est donnée en fourchette, puis recalculée en continu dès les premières étapes
- Une qualité qui dépasserait la mémoire disponible est grisée, avec l'explication
- Une qualité trop grossière pour les zones conservées est signalée
- Le dernier choix est mémorisé pour le projet

## Pendant le calcul

Règles :
- La forme évolue en direct dans la vue 3D
- Affichage : étape en cours, temps écoulé, temps restant, courbe de rigidité
- « Arrêter et garder » conserve la forme actuelle ; « Annuler » l'abandonne
- « Affiner » relance dans la qualité supérieure en partant de la forme obtenue
- Un seul calcul à la fois
- Le PC reste utilisable pendant le calcul
- Fermer l'onglet n'arrête pas le calcul ; le rouvrir retrouve la progression
- Avertissement à la fermeture de l'application si un calcul est en cours

## Forme obtenue

Règles :
- Curseur « Seuil de matière » pour épaissir ou affiner la forme après le calcul, avec la masse mise à jour
- Comparaison avec le volume de départ, affiché en transparence
- Morceaux détachés signalés
- Le résultat est enregistré avec les réglages qui l'ont produit ; il est marqué « périmé » si l'étude change
- Une étude garde ses 10 derniers résultats, que l'on peut renommer ou supprimer

## Critères d'acceptation

- Masse obtenue à moins de 1 % de la masse visée
- Zones conservées toujours pleines, zones interdites toujours vides
- Même étude et même qualité : même résultat
- Durée réelle à moins de 30 % de l'estimation affichée après 5 étapes
- La forme est nettement plus rigide qu'une répartition uniforme de la même masse
- Annulation effective en moins de 3 s

## Hors périmètre

- Export (feature 007)
- Porte-à-faux, épaisseur minimale, symétrie (feature 009)
- Plusieurs variantes à la suite (feature 010)
