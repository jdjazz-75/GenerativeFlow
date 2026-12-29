# Feature 002 — Import STEP et visualisation

Contexte commun : `features/000-general/features.md`

## Objet

- Ouvrir un volume dessiné dans Fusion et le voir en 3D, fidèle à l'original
- Pouvoir désigner chaque face de la pièce (perçage, appui, plat), base de toutes les features suivantes

## Import

Point d'accès : étape Modèle, bouton « Importer un STEP », ou glisser-déposer du fichier dans la vue 3D

Règles :
- Formats acceptés : `.step` et `.stp`
- Le fichier doit contenir un seul solide fermé
  - Plusieurs solides : l'utilisateur choisit lequel importer
  - Aucun solide fermé : l'import est refusé avec une explication
- L'unité du fichier est lue et convertie en mm
- Une pièce de moins de 1 mm ou de plus de 1000 mm déclenche un avertissement sur l'unité
- La progression s'affiche, et l'import peut être annulé
- Un STL, OBJ ou 3MF est refusé avec le conseil d'exporter en STEP depuis Fusion

## Vue 3D

Règles :
- Pièce ombrée avec arêtes visibles
- Modes d'affichage : ombré avec arêtes, ombré, transparent
- Cadrage automatique après l'import
- Plan de coupe déplaçable selon X, Y ou Z

## Sélection de faces

Règles :
- Survol en surbrillance, clic pour sélectionner, Ctrl + clic pour en ajouter
- Le panneau Propriétés décrit la face : type (plan, cylindre, autre), aire, et diamètre pour un perçage
- Les perçages sont reconnus, même si le cylindre est découpé en deux demi-faces, et sélectionnés d'un seul clic
- Le navigateur liste les perçages détectés, groupés par diamètre
- « Sélectionner les semblables » ajoute les perçages de même diamètre
- « Étendre aux faces tangentes » ajoute les faces voisines dans la continuité

## Informations de la pièce

Champs affichés :
- Nom du fichier
- Dimensions X × Y × Z en mm
- Volume en cm³
- Nombre de faces et de perçages

## Critères d'acceptation

- Volume affiché à moins de 0,1 % de celui indiqué par Fusion
- Une pièce de 200 faces s'importe et s'affiche en moins de 5 s
- Un clic sur un perçage M5 donne son diamètre à 0,01 mm près
- Un fichier corrompu donne un message clair et ne bloque pas l'application

## Hors périmètre

- Modification de la géométrie
- Assemblages à plusieurs pièces
- Mesures entre deux faces
