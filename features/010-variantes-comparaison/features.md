# Feature 010 — Variantes et comparaison

Contexte commun : `features/000-general/features.md`

## Objet

- Explorer plusieurs solutions d'un coup, puis choisir en comparant : c'est l'esprit du generative design

## Préparer les variantes

Point d'accès : étape Calcul, bouton « Générer des variantes »

Champs (une ou plusieurs valeurs chacun) :
- Matières
- Masses visées, en %
- Sens d'impression
- Porte-à-faux limité : oui, non
- Qualité, commune à toutes les variantes (Aperçu par défaut)

Règles :
- Le nombre de variantes et la durée totale estimée se mettent à jour pendant le choix
- Au-delà de 12 variantes, ou d'une heure, une confirmation est demandée
- Chaque variante se décoche individuellement avant le lancement

## Calcul en série

Règles :
- Les variantes se calculent l'une après l'autre, sans intervention
- Les résultats sont consultables dès qu'ils sont prêts
- On peut suspendre, reprendre, retirer ou réordonner les variantes en attente
- L'échec d'une variante n'arrête pas les autres
- Fermer puis relancer l'application reprend la série à la variante suivante
- Géométrie finale et vérification de la résistance sont enchaînées automatiquement

## Comparer

Règles :
- Galerie de vignettes, toutes sous le même angle
- Tableau triable : matière, masse, coefficient de sécurité, déplacement, aire à soutenir
- Graphique masse / coefficient de sécurité ; un clic sur un point sélectionne la variante
- Les meilleurs compromis (aucune autre variante n'est à la fois plus légère et plus solide) sont mis en évidence
- Filtres : coefficient minimal, masse maximale, matière
- Comparaison côte à côte de 2 à 4 variantes, avec vues 3D synchronisées et échelle de couleurs commune

## Choisir

Règles :
- Marquer une variante comme favorite
- « Affiner » relance la variante choisie en qualité supérieure
- Export direct depuis la comparaison

## Critères d'acceptation

- 6 variantes en qualité Aperçu se calculent sans intervention
- Trouver la variante la plus légère avec un coefficient d'au moins 2 prend moins de 30 s
- Quatre vues synchronisées restent fluides
- Un arrêt brutal pendant une série ne perd aucune variante terminée

## Hors périmètre

- Calculs simultanés
- Exploration automatique par intelligence artificielle
