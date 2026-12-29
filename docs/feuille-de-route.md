# Feuille de route

## Vue d'ensemble

| N° | Feature | Ce que tu peux faire à la fin |
|---|---|---|
| 001 | [Socle de l'application](../features/001-socle-application/features.md) | Lancer l'application et naviguer dans la vue 3D |
| 002 | [Import STEP et visualisation](../features/002-import-step-visualisation/features.md) | Voir ta pièce et cliquer sur ses perçages |
| 003 | [Projets et matériaux](../features/003-projets-materiaux/features.md) | Retrouver ton travail, régler PLA et PETG |
| 004 | [Définition de l'étude](../features/004-definition-etude/features.md) | Décrire fixations et efforts |
| 005 | [Moteur et analyse statique](../features/005-analyse-statique/features.md) | Voir comment la pièce pleine se déforme |
| 006 | [Optimisation topologique](../features/006-optimisation-topologique/features.md) | Obtenir la forme optimisée |
| 007 | [Géométrie finale et export](../features/007-geometrie-export/features.md) | **Imprimer ta première pièce** |
| 008 | [Vérification de la résistance](../features/008-verification-resistance/features.md) | Savoir si elle risque de casser |
| 009 | [Contraintes d'impression FDM](../features/009-contraintes-fdm/features.md) | Imprimer avec peu ou pas de supports |
| 010 | [Variantes et comparaison](../features/010-variantes-comparaison/features.md) | Comparer plusieurs solutions |
| 011 | [Finitions et confort](../features/011-finitions/features.md) | Mettre à jour le STEP sans refaire l'étude |

## Jalons

1. **Je vois ma pièce** (001 à 003) : application utilisable, sans calcul.
2. **Je fais confiance au calcul** (004 et 005) : moteur validé sur des cas connus.
3. **J'imprime** (006 et 007) : première version utile. Imprimer une vraie pièce avant de continuer.
4. **J'imprime mieux** (008 et 009) : résistance et imprimabilité.
5. **Je compare** (010 et 011) : generative design complet.

Après le jalon 3, relis les features 008 à 011 : l'usage réel aura sans doute changé tes priorités.

## Liste des fonctionnalités

| Domaine | Fonctionnalités | Feature |
|---|---|---|
| Application | Lancement par double-clic, disposition type Fusion, FR/EN, thème clair et sombre | 001 |
| Application | Traitements longs avec progression et annulation, journal | 001 |
| Modèle | Import STEP, contrôle du solide et de l'unité | 002 |
| Modèle | Vue 3D, plan de coupe, modes d'affichage | 002 |
| Modèle | Sélection de faces, détection des perçages, faces semblables | 002 |
| Projet | Enregistrement automatique, accueil avec vignettes, annuler et rétablir | 003 |
| Projet | Bibliothèque de matériaux (PLA, PETG, personnalisés) | 003 |
| Étude | Fixations, efforts en N ou kg, plusieurs cas de charge | 004 |
| Étude | Zones conservées et interdites, masse visée | 004 |
| Étude | Contrôle avant calcul | 004 |
| Calcul | Solveur validé, déplacement, contrainte, déformée, sonde | 005 |
| Calcul | Choix de la qualité au lancement avec durée estimée | 006 |
| Calcul | Forme en direct, arrêter et garder, affiner | 006 |
| Résultat | Lissage, perçages exacts, contrôle d'étanchéité | 007 |
| Export | 3MF, STL, STEP allégé, ouverture dans le slicer | 007 |
| Résultat | Coefficient de sécurité indicatif, résistance entre couches | 008 |
| Impression | Sens d'impression, épaisseur minimale, porte-à-faux, symétrie | 009 |
| Résultat | Séries de variantes, tableau, graphique, vues synchronisées | 010 |
| Confort | Remplacement du STEP, exemples, raccourcis, fiche de résultat | 011 |

## Dérouler une feature

Chaque dossier `features/NNN-nom/` contient :

- `features.md` : le besoin. C'est le fichier à modifier si tu changes d'avis.
- `speckit.md` : les commandes à copier dans Claude Code, dans l'ordre.

```text
specify → clarify → plan → tasks → analyze → implement ⇄ converge → valider → fusionner
```

| Étape | Ce qu'elle produit | Ton rôle |
|---|---|---|
| specify | Une branche et `spec.md` (quoi et pourquoi) | Relire : est-ce bien ton besoin ? |
| clarify | Jusqu'à 5 questions, réponses ajoutées à la spec | Répondre |
| plan | `plan.md`, `research.md`, modèle de données, contrats d'API | Vérifier qu'il reste simple |
| tasks | `tasks.md`, tâches rangées par user story | Parcourir |
| analyze | Un rapport d'incohérences, sans rien modifier | Faire corriger les points graves |
| implement | Le code et les tests | Essayer après chaque user story |
| converge | Compare le code à la spec, et ajoute les tâches manquantes | Relancer implement si besoin |

Conseils :

- Une conversation Claude Code par étape importante (`/clear` entre deux) : les fichiers suffisent à reprendre.
- L'extension Git de Spec Kit propose des commits entre les étapes : accepte-les, ils servent de points de retour.
- Les numéros se suivent seuls si tu réalises les features dans l'ordre et que tu fusionnes chacune avant la suivante.
- Pour changer un principe ou une technologie : `/speckit-constitution`, puis mets à jour les `features.md` concernés.
