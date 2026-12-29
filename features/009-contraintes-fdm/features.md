# Feature 009 — Contraintes d'impression FDM

Contexte commun : `features/000-general/features.md`

## Objet

- Obtenir des formes qui s'impriment bien : peu de supports, pas de bras trop fins
- Rester maître de l'esthétique grâce à la symétrie

Point d'accès : étape Étude, groupe « Impression »

## Sens d'impression

Champs :
- Direction verticale : ±X, ±Y ou ±Z

Règles :
- Le plateau est dessiné sous la pièce
- Le choix est partagé avec la vérification de la résistance (feature 008)
- Volume d'impression réglable dans les paramètres ; avertissement si la pièce ne rentre pas

## Épaisseur minimale

Champs :
- Épaisseur minimale des bras, en mm (2,4 mm par défaut)

Règles :
- Aide : pour une buse de 0,4 mm, 1,6 mm correspond à 4 passages de buse
- Une qualité trop grossière pour respecter cette épaisseur est signalée au lancement, avec la qualité qui convient

## Porte-à-faux

Champs :
- Limiter les porte-à-faux : non (par défaut), ou oui
- Angle limite : 45° depuis la verticale

Règles :
- La forme obtenue se soutient elle-même à partir du plateau
- Les zones conservées ne sont pas modifiées ; celles qui demandent un support sont signalées
- L'écran prévient que la pièce sera moins rigide ou plus lourde, et que le calcul est plus long

## Analyse des supports

Règles :
- Sur tout résultat, avec ou sans limitation, les surfaces en porte-à-faux s'affichent en couleur
- L'aire à soutenir est donnée en cm² pour les six sens d'impression, et le meilleur est suggéré

## Symétrie

Champs :
- Plans de symétrie : XY, XZ, YZ, un ou plusieurs, centrés sur la pièce

Règles :
- Plan affiché dans la vue 3D
- Avertissement si le volume de départ ou les zones conservées ne sont pas symétriques

## Rigidité selon les couches

Champs :
- Tenir compte des couches : oui (par défaut), ou non

Règles :
- La matière est moins rigide perpendiculairement aux couches ; l'optimisation et la vérification en tiennent compte

## Critères d'acceptation

- Avec la limitation, moins de 5 % de l'aire libre dépasse 45° (hors zones conservées)
- Aucun bras plus fin que l'épaisseur minimale, à un voxel près
- Avec une symétrie, les deux moitiés sont identiques
- Sans aucune contrainte, le résultat est le même qu'à la feature 006

## Hors périmètre

- Sens d'impression en biais
- Génération de supports
- Contraintes d'usinage ou de moulage
