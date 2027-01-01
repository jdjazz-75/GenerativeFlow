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
.\.venv\Scripts\python.exe -m tests.fast                    # suite rapide, en trois parts simultanées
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
| 14 | Sonder le côté du plateau, près puis loin du mur, puis le bord d'un perçage fixé | La contrainte baisse et le déplacement monte. « Peu fiable » au bord du perçage, et partout sur la face chargée | US3, FR-025, FR-026 |
| 15 | Déformée, facteur, animation, puis étape Étude | Le plateau de l'équerre descend, le facteur est écrit dans la légende, puis la pièce reprend sa forme | US4, FR-027, FR-028 |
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

## Résultats (user story 2, 01/01/2027)

Même PC, noyaux déjà compilés. Du clic aux couleurs :

| Mesure | Résultat | Limite |
|---|---|---|
| Équerre, 100 000 voxels, un cas | 2,4 s | |
| Plaque de 500 faces, 125 000 voxels, deux cas (SC-006) | 12,1 à 15,8 s, PC bridé | 30 s |
| Images par seconde pendant ce calcul, puis en couleurs (SC-007) | 57 à 60, puis 60 | 30 |
| Changer de cas ou de champ, sur cette plaque (SC-010) | 0,08 à 0,33 s, clic de l'outil de test compris | 0,5 s |
| Arrêter une analyse en très fin et fermer le projet (SC-008) | 0,3 s | 2 s |
| Équerre, 1 million de voxels, deux cas, moteur seul | 21,7 s, 1,8 Go | 4 Go |

| Qualité, équerre, 10 kg | Déplacement | Contrainte maximale | Pic écarté |
|---|---|---|---|
| Standard (voxels de 0,684 mm) | 1,36 mm | 10,8 MPa | 16,2 MPa |
| Très fin (voxels de 0,318 mm) | 1,36 mm | 13,3 MPa | 19,8 MPa |

- **Déplacement de l'équerre, à la main** : deux poutres de 40 × 8 mm en PLA, tenues au bas des perçages du mur, donnent 1,39 mm au bout du plateau.
- **La contrainte maximale monte avec la finesse**, pas le déplacement. Le maximum est au bord d'un perçage fixé : la bande ignorée fait 2 voxels, donc 1,4 mm en standard et 0,6 mm en très fin, et la contrainte grimpe près du bord. C'est la règle choisie, et la raison d'écrire le pic à côté. Comparer deux études se fait à la même qualité.
- **Légende de la traction et de la compression** : un dégradé de plus de huit couleurs bloquait l'écran 0,25 à 0,43 s à sa première apparition, le temps qu'Edge prépare un programme graphique. Il est dessiné en deux moitiés.
- **Suite rapide** : 802 tests en 109 s, le PC étant très bridé ce jour-là. Dans les mêmes conditions, les 738 tests de la user story 1 prennent 158 s. À mesurer de nouveau à pleine vitesse, la limite étant de 60 s.
- **Limites des features 002 et 003** : même constat que pour la user story 1. `plate_200` s'affiche en 5,5 s, `plate_500` en 6,5 s, et son projet s'ouvre en 6,6 s, pour 5 s demandées. Le noyau CAO met à lui seul 3,0 s à se charger ; l'analyse y ajoute 0,02 s.

## Résultats (user story 3, 01/01/2027)

Même PC, toujours bridé.

| Mesure | Résultat |
|---|---|
| Du clic à l'étiquette, plaque de 500 faces | 0,11 s au premier clic, puis 0,03 à 0,04 s |
| Chercher le point parmi 500 000, puis 2 millions de triangles | 26 ms, puis 100 ms |

- **Point visible jugé caché** : dans un perçage de 3 mm, l'étiquette était parfois pâle alors que le point venait d'être cliqué. Le contrôle partait de 0,25 mm hors de la matière, ce qui suffit à passer sous le bord du trou. Il essaie maintenant aussi le long du regard : aucune erreur sur 60 clics dans des perçages. Quand le point passe vraiment derrière la pièce, son repère pâlit et son texte reste lisible.
- **Face chargée** : toute une face qui reçoit un effort est dans la bande de 2 voxels, donc peu fiable partout. L'étiquette en donne la raison.
- **Suite rapide** : 802 tests en 94 s, toujours PC bridé.
- **Limites des features 002 et 003** : `plate_200` s'affiche en 4,4 s. `plate_500` en 6,5 s et son projet en 6,5 s, pour 5 s demandées, comme à la user story 2.

## Résultats (user story 4, 01/01/2027)

Même PC, encore plus bridé. Sur la plaque de 500 faces :

| Mesure | Résultat | Limite |
|---|---|---|
| Images par seconde pendant l'animation | 60 | 30 |
| Images par seconde pendant le réglage du facteur | 55 | 30 |
| Changer de cas ou de champ (SC-010) | 0,09 à 0,34 s | 0,5 s |

- **Équerre, 10 kg** : 1,36 mm de déplacement pour une pièce de 60 mm, donc un facteur de départ de 4, réglable de 1 à 20. Le plateau descend, et le mur se courbe sous les perçages.
- **Limites des features 002 et 003** : `plate_500` s'affiche ou s'ouvre en 6,6 à 9,1 s, pour 5 s demandées. La déformée n'en est pas la cause : mesurées tour à tour, l'interface du commit précédent donne 8,1 s en moyenne et celle-ci 8,0 s (quatre mesures chacune).
- **Parcours instable corrigé** : « un projet dont le dossier a disparu » effaçait parfois le dossier pendant l'écriture de la vignette, ce que Windows refuse. Il attend maintenant la vignette.

## Résultats (user story 5, 01/01/2027)

Contrôle 16, sur `ribbed_plate` (plaque de 6 mm, nervure de 1,5 mm), écrite par `tests\fixtures\make_parts.py` : en Aperçu, 2 voxels font 1,7 mm. L'avertissement donne la paroi, la marque dans la vue, et propose Standard, qui le fait disparaître.

| Mesure | Résultat | Limite |
|---|---|---|
| Parois de la plaque de 500 faces | 0,5 s, dans le processus de contrôle | |
| Parois des pièces réelles | 0,1 à 0,2 s | |
| Mémoire estimée, comparée à la mémoire mesurée | de -2 à +25 %, sauf pour un bloc (3 fois trop) | Pas trop peu |
| Plaque de 500 faces, deux cas (SC-006) | 12,3 s | 30 s |

- **Fixations et efforts** : ils conservent 3 mm par défaut. Sur une pièce d'environ 400 cm³, 2 voxels font déjà 3,1 mm en Standard : l'avertissement les nomme et propose Fin.
- **Aucune pièce réelle** n'a de paroi trop mince, même en Aperçu : la plus mince fait 2,5 mm, pour 1,9 mm demandés.
- **Limites des features 002 et 003** : `plate_500` s'affiche ou s'ouvre en 6,5 s, pour 5 s demandées, comme avant cette story.

## Rejeu complet (finition, 01/01/2027)

Les 17 contrôles à la main ont été rejoués dans Edge, sur la version construite et un dossier de données vide. **Tous sont conformes.** Le PC était bridé.

| # | Ce qui a été relevé |
|---|---|
| 1 | Accueil affiché en 1,5 s au premier lancement comme au suivant |
| 2 | Cinq cas dans leur tolérance : −1,09 %, −0,03 %, +0,01 %, −1,04 % et 0 %. Lancée dès l'ouverture, pendant la première compilation, la vérification dure 55 s |
| 3 | Arrêt en 0,3 s, résultat précédent gardé |
| 6 | 60 images/s en tournant, 59 avec le plan de coupe |
| 7 | Équerre, 10 kg : 1,36 mm, 10,8 MPa, pic écarté de 16,2 MPa, 39,7 g |
| 8 | 1,36 mm avec 10 kg, 2,72 mm avec 20 kg |
| 11 | D'un cas à l'autre en 0,05 s au plus |
| 13 | Question posée, puis arrêt et fermeture en 0,4 s |
| 14 | Côté du plateau : 0,64 mm et 1,03 MPa près du mur, 2,25 mm et 0,63 MPa au bout (20 kg) |
| 15 | Facteur écrit dans la légende, le plateau descend, la pièce reprend sa forme à l'étape Étude |
| 17 | Aucun texte français en anglais, ni dans « À propos » ni à l'étape Calcul |

Les contrôles 4, 5, 9, 10, 12 et 16 n'ont pas de valeur à relever.

| Mesure | Résultat | Limite |
|---|---|---|
| Vérification complète, noyaux déjà compilés | 5,5 s | 2 min |
| Équerre, 100 000 voxels, deux cas, du clic à l'affichage | 3,5 s | 30 s |
| Plaque de 500 faces, 125 000 voxels, deux cas | 12,8 s | 30 s |
| Mémoire, équerre à 1 034 000 voxels, deux cas | 1,6 Go, en 18 s | 4 Go |
| Mémoire, plaque de 112 × 112 × 10 mm à 1 061 000 voxels, deux cas | 1,7 Go, en 28 s | 4 Go |
| Réponse de l'API pendant un calcul (612 demandes) | 8 ms au pire | 200 ms |
| Suite rapide du backend, 848 tests | 46 s | 60 s |

- **Suite rapide** : lancée d'un seul bloc, elle prend 98 s, quand celle de `main` en prend 65 dans les mêmes conditions. Les 203 tests ajoutés font la différence. `python -m tests.fast` la lance en trois parts simultanées, sans rien retirer.
- **Couverture** : `engine/` 94 %, `app/` 95 %. Une fois compilés, les noyaux Numba échappent à la mesure, et `engine/` tombe à 82 % : leurs tests ont été relancés sans compilation pour les compter.
- **Autres contrôles** : 78 cas de référence, 27 tests lents, 772 tests de l'interface et 119 parcours Edge passent.
- **Après la convergence (T048 à T054)** : 858 tests rapides en 56 s, 94 cas de référence, 27 tests lents, 774 tests de l'interface et 119 parcours Edge passent. Sur les 15 pièces d'essai analysables, avec deux cas de charge chacune, l'écart entre réactions et efforts est de 0,00004 % au pire, pour 0,1 % permis (SC-004).
- **Limites des features 002 et 003, toujours dépassées** : `plate_500` s'affiche en 7,0 s et son projet s'ouvre en 6,5 s, pour 5 s demandées. Cette feature n'y est pour rien : l'import seul, juste après un démarrage, prend 5,97 s sur `main` et 5,92 s ici (trois mesures alternées). À mesurer de nouveau quand le PC ne sera plus bridé.
