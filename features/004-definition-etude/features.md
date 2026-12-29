# Feature 004 — Définition de l'étude

Contexte commun : `features/000-general/features.md`

## Objet

- Décrire en quelques clics ce que la pièce doit supporter et ce qui ne doit pas bouger
- Empêcher de lancer un calcul qui n'aurait pas de sens

Point d'accès : étape Étude, active dès qu'un modèle est importé

## Matière et objectif

Champs :
- Matière (liste de la bibliothèque, PLA par défaut)
- Masse visée, en % du volume de départ (30 % par défaut, de 5 à 90)

Règles :
- La masse estimée en grammes se met à jour pendant la saisie

## Zones conservées

Champs :
- Faces
- Épaisseur de matière gardée autour (3 mm par défaut)

Règles :
- Une face choisie comme fixation ou comme effort devient conservée d'office
- L'épaisseur est visible en transparence verte dans la vue 3D
- « Conserver tous les perçages » s'applique en un clic

## Zones interdites

Champs :
- Forme : cylindre dans l'axe d'un perçage (passage de vis et d'outil), ou boîte
- Dimensions et position

Règles :
- Un perçage reste toujours vide : inutile de le déclarer
- Zone affichée en rouge transparent, déplaçable et redimensionnable avec des poignées ou au clavier

## Fixations

Champs :
- Faces
- Type : fixe (vissée ou collée), ou appui glissant (bloqué seulement perpendiculairement à la face)

## Efforts et cas de charge

Champs d'un effort :
- Faces
- Valeur, en N ou en kg (1 kg = 9,81 N)
- Direction : perpendiculaire à la face, selon X, Y ou Z, ou vecteur libre ; bouton « Inverser »

Champs d'un cas de charge :
- Nom (« Poids », « Choc latéral »)
- Efforts qui agissent ensemble
- Importance (1 par défaut)

Règles :
- Une étude a au moins un cas de charge ; le premier est créé d'office
- La valeur est la force totale, répartie sur les faces choisies
- L'effort est dessiné par une flèche dont la longueur suit la valeur
- Un seul cas est affiché à la fois ; les autres sont estompés
- Aide contextuelle : « Pensez aux efforts accidentels : une pièce optimisée pour une seule direction est fragile dans les autres »

## Plusieurs études

Règles :
- Un projet peut contenir plusieurs études ; on peut les dupliquer, renommer et supprimer

## Contrôle avant calcul

Règles :
- Une liste de contrôle permanente indique ce qui est prêt et ce qui manque ; un clic mène au bon outil
- Erreurs bloquantes :
  - aucune fixation, ou aucun effort
  - pièce libre de bouger (un seul appui glissant, par exemple)
  - zone interdite qui recouvre une zone conservée
  - zones conservées plus lourdes que la masse visée
- Avertissements non bloquants :
  - un seul cas de charge
  - effort appliqué sur une face de fixation
  - zone conservée de moins de 2 mm

## Critères d'acceptation

- Un utilisateur qui connaît sa pièce définit une étude simple (2 fixations, 1 effort) en moins de 2 minutes
- 10 kg et 98,1 N donnent exactement la même étude
- Fermer et rouvrir le projet restitue l'étude à l'identique
- Chaque erreur bloquante est détectée avant tout calcul

## Hors périmètre

- Couples, pressions, poids propre, vibrations
- Contraintes d'impression (feature 009)
