# Validation : Moteur de calcul et analyse statique

## Préparer

```powershell
.\install.bat                                                        # Numba en plus, NumPy change de version
cd backend
.\.venv\Scripts\python.exe tests\fixtures\make_parts.py $env:TEMP\pieces   # pièces d'essai
```

Pour ne pas mélanger ces essais avec de vrais projets, lancer l'application avec `GENERATIVEFLOW_DATA_DIR` sur un dossier vide. L'équerre des essais est `bracket.step`.

## Contrôles automatiques

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests\validation -v    # cas de référence : lire les écarts affichés
```

Les autres commandes sont celles de la [feature 001](../001-socle-application/quickstart.md#contrôles-automatiques).

## Contrôles à la main

| # | Action | Attendu | Couvre |
|---|---|---|---|
| 1 | Premier lancement sur un dossier vide, ouvrir « À propos » | L'interface s'affiche aussi vite qu'avant. « Le calcul n'a pas encore été vérifié sur ce PC » | FR-008 |
| 2 | Lancer la vérification sans projet ouvert | Progression, puis un tableau : attendu, calculé, écart, tolérance, tout est bon | US1, FR-009, FR-010, SC-012 |
| 3 | La relancer et l'annuler | Arrêt en moins de 2 s, le résultat précédent reste | FR-009, SC-008 |
| 4 | Fermer l'onglet pendant une vérification, le rouvrir | Progression retrouvée | FR-015 |
| 5 | Importer l'équerre, fixer deux perçages, 10 kg sur le plateau, étape Calcul | « Analyser la pièce pleine » est proposé | US2, FR-011 |
| 6 | Lancer, tourner autour de la pièce et la couper pendant le calcul | Fluide | FR-014, SC-007 |
| 7 | Lire les résultats, passer d'un champ à l'autre | Valeurs, légende et couleurs changent ensemble. Le maximum est marqué | FR-017 à FR-021 |
| 8 | Doubler l'effort, relancer | « Périmée » avant, puis un déplacement doublé | FR-005, FR-034, SC-005 |
| 9 | Changer un effort, puis Ctrl + Z | Périmée, puis à jour | FR-034 |
| 10 | Renommer l'étude, changer la masse visée | Toujours à jour | FR-035 |
| 11 | Ajouter un cas latéral, relancer, passer de l'un à l'autre | Sans attente | FR-022, SC-010 |
| 12 | Fermer et rouvrir le projet | Analyse retrouvée | FR-033, SC-011 |
| 13 | Fermer le projet pendant un calcul | Confirmation, puis annulation | FR-015 |
| 14 | Sonder le haut d'une paroi, près puis loin de la fixation | La contrainte baisse, « peu fiable » au bord | US3 |
| 15 | Déformée, facteur, animation, puis étape Étude | L'équerre plie dans le sens de l'effort, puis reprend sa forme | US4 |
| 16 | Plaque à nervure mince, qualité Aperçu | Avertissement, et la qualité proposée le fait disparaître | US5 |
| 17 | Passer en anglais et en thème sombre, refaire 2 et 7 | Aucun texte français, couleurs lisibles | FR-036 |

## Mesures à relever

| Mesure | Limite | Couvre |
|---|---|---|
| Vérification complète, noyaux déjà compilés | 2 min | SC-012 |
| Équerre, 100 000 voxels, deux cas, du clic à l'affichage | 30 s | SC-006 |
| Mémoire du processus de calcul, 1 million de voxels : équerre, puis grande plaque | 4 Go | Constitution |
| Réponse de l'API pendant un calcul | 200 ms | Principe IV |
| Première compilation des noyaux, et lancements suivants | à noter | R9 |
| Suite rapide du backend | 60 s | Principe VII |

## Résultats (user story 1, 01/01/2027)

AMD Ryzen AI 7 350, 14 fils sur 16, noyaux déjà compilés.

| Mesure | Résultat | Limite |
|---|---|---|
| Vérification complète | 5 s | 2 min |
| Équerre, 109 000 voxels, un cas | 1,8 s, 14 itérations, 0,4 Go | |
| Plaque de 200 × 120 × 4 mm, 124 000 voxels, un cas | 3,3 s, 23 itérations, 0,5 Go | |
| Équerre, 1 034 000 voxels | 10 s, 16 itérations, 1,3 Go | 4 Go |
| Même plaque, 1 034 000 voxels | 21 s, 15 itérations, 1,9 Go | 4 Go |
| Annulation d'une vérification | moins de 2 s, à trois moments différents | 2 s |
| Réponse de l'API pendant une vérification | moins de 200 ms | 200 ms |
| Première compilation des noyaux, puis lancements suivants | 32 s, puis 1,3 s | |

| Cas de référence | Écart dans « À propos » | Pire écart des tests | Tolérance |
|---|---|---|---|
| Flèche d'une poutre | −1,1 % | −3,8 % (dès 6 voxels d'épaisseur) | 5 % |
| Contrainte dans une poutre | −0,03 % | +2,3 % (dès 4 voxels d'épaisseur) | 5 % |
| Allongement d'une barre | +0,01 % | +0,03 % | 2 % |
| Contrainte au bord d'un trou | −1,0 % | −3,6 % (dès 12 voxels de diamètre) | 5 % |
| Équilibre des forces | 0 % | 0 % | 0,1 % |

- **Grande plaque à 1 million de voxels** : 10 s de sa préparation se passent dans une seule opération de SciPy. Une annulation y arrête le processus de force, qui redémarre seul.
- **Suite rapide** : 738 tests en 59,8 s pour une limite de 60 s, donc sans marge, et 81 s quand le PC est bridé. Les cas de référence ont leur propre commande, `pytest tests/validation`.
- **Limites des features 002 et 003, toujours dépassées quand le PC est bridé** : `plate_500` s'affiche en 7,0 s et son projet s'ouvre en 6,6 s, pour 5 s demandées. Ce sont les durées déjà notées pour la 004. La préparation du calcul en arrière-plan n'en est pas la cause : en chargeant tout le moteur avant de se dire prêt, comme avant, et sans cette préparation, il faut 7,7 et 7,8 s (trois mesures alternées). Au premier passage, PC moins chargé : 5,4 et 5,1 s. À mesurer de nouveau à pleine vitesse.
