# Validation : Définition de l'étude

## Préparer

```powershell
.\install.bat                                                        # une dépendance de plus
cd backend
.\.venv\Scripts\python.exe tests\fixtures\make_parts.py $env:TEMP\pieces   # pièces d'essai
```

Pour ne pas mélanger ces essais avec de vrais projets, lancer l'application avec `GENERATIVEFLOW_DATA_DIR` sur un dossier vide. L'équerre des essais est `bracket.step`.

## Contrôles automatiques

Les commandes sont celles de la [feature 001](../001-socle-application/quickstart.md#contrôles-automatiques).

## Contrôles à la main

| # | Action | Attendu | Couvre |
|---|---|---|---|
| 1 | Importer l'équerre, ouvrir l'étape Étude | PLA, 30 %, un cas vide. La liste réclame une fixation et un effort | US1, FR-001, FR-009 |
| 2 | Chronométrer : fixer deux perçages, puis 10 kg sur le plateau | Moins de 2 minutes. Plus rien ne bloque | SC-001 |
| 3 | Passer l'effort en N, puis taper 98,1 | 98,1 N affichés, puis aucune modification à annuler | SC-002, FR-016 |
| 4 | Essayer X, Y, Z, un vecteur, « Inverser », puis un perçage | La flèche suit ; « Dans l'axe du perçage » apparaît | FR-018, FR-019 |
| 5 | Supprimer les fixations | Calcul grisé avec la raison ; un clic ouvre l'outil Fixation | FR-037, FR-040 |
| 6 | Mettre un seul appui glissant sur une face plane, puis dans un perçage | La liste dit chaque fois ce qui bouge encore | FR-012, R4 |
| 7 | Ajouter un cas « Choc latéral », passer de l'un à l'autre | Flèches de l'autre cas estompées ; l'avertissement disparaît | US2 |
| 8 | Conserver tous les perçages, changer l'épaisseur, regarder en transparence et en coupe | Matière verte à la bonne épaisseur, jamais hors de la pièce | US3, FR-028 |
| 9 | Monter une épaisseur à 30 mm | Erreur avec les deux masses | FR-038 |
| 10 | Poser un cylindre dans l'axe d'un perçage, le retourner, tirer ses poignées, taper ses dimensions | Vue et champs d'accord | US4, FR-031, FR-033 |
| 11 | Poser une boîte sur une fixation | Erreur qui nomme les deux | FR-038 |
| 12 | Dupliquer l'étude, changer la copie, revenir, supprimer la copie, Ctrl + Z | La première est intacte, la copie revient | US5 |
| 13 | Tuer l'application, relancer, ouvrir | Tout est là, avec la même étude active | SC-003 |
| 14 | Ouvrir un projet créé avec la feature 003 | Sa matière est gardée, le reste est aux valeurs de départ, `project.v1.json` est dans son dossier | FR-042 |
| 15 | Ouvrir un outil, puis Échap, Ctrl + Z, changer d'étape | Rien n'est validé | FR-003 |
| 16 | Passer en anglais et en thème sombre, refaire 1, 5, 6 et 8 | Aucun texte français, noms par défaut traduits, couleurs lisibles | FR-043, FR-044 |

## Mesures à relever

| Mesure | Limite | Couvre |
|---|---|---|
| Liste de contrôle après un changement, `plate_500`, 3 perçages et le dessus | 1 s | SC-005 |
| La même, les 484 perçages conservés d'un coup | 1 s, sinon le noter ici | SC-005 |
| Masse estimée pendant la saisie | 100 ms | SC-006 |
| Masse des zones conservées, comparée à un calcul à la main | 5 % | SC-007 |
| Images par seconde avec 20 éléments, et en tirant une poignée | 30 | SC-008 |
| Réponse de l'API pendant le contrôle le plus long | 200 ms | Principe IV |
| Suite rapide du backend | 60 s | Principe VII |

### Relevé après la user story 1, le 31/12/2026

- **Liste de contrôle** (`plate_500`) : 0,81 s la première fois, 0,40 s après un changement de face, immédiate après un changement de force. L'interface attend 0,15 s de plus, après la dernière frappe. Avec les 484 perçages conservés d'un coup : 1,59 s, au-dessus de la limite ; à revoir avec la user story 3.
- **Reste de l'API pendant ce contrôle** : 17 ms au plus.
- **Suite rapide** : 65 s sur un PC chaud, où celle de la feature 003 en prend 63, contre 52 au repos. À mesurer de nouveau au repos.

### Relevé après la user story 3, le 31/12/2026

- **Liste de contrôle, les 484 perçages de `plate_500` conservés d'un coup** : 2,1 s après le clic, attente de 0,15 s comprise, et autant quand leur épaisseur change. Au-dessus de la limite, et gardé ainsi (voir R3 de `research.md`). Une modification qui ne touche pas aux zones reste sous 0,5 s, et l'application répond pendant ce temps.
- **Images par seconde**, avec ces 484 zones : 60, y compris en transparence et avec le plan de coupe.

### Relevé après la user story 4, le 31/12/2026

- **Images par seconde**, `plate_500` avec 20 éléments (4 fixations, 6 efforts, 4 zones conservées, 6 interdites) : 60 en tournant la vue, 56 en tirant une poignée, et 53 pendant que deux autres parcours occupent le PC. Avant correction : 46 et 16, car chaque mouvement redessinait toute la vue. Mesuré par un parcours de `study-obstacles.spec.ts`, à chaque lancement.

### Guide rejoué en entier, le 31/12/2026

Les 16 contrôles passent. Ils ont été joués par un robot dans Edge, avec des captures relues à l'œil ; le n° 2 (2 minutes) reste à chronométrer à la main.

Le processeur était bridé pendant ces mesures : 2,4 GHz sur un cœur occupé, pour 5 GHz annoncés.

| Mesure | Relevé | Limite |
|---|---|---|
| Liste de contrôle, `plate_500`, épaisseur changée sur 3 perçages | 0,62 à 0,70 s | 1 s |
| La même, force seule changée | 0,17 s | 1 s |
| La même, les 484 perçages conservés d'un coup | 1,7 à 1,9 s | 1 s, dépassement accepté (R3) |
| Masse estimée pendant la saisie | 2 ms | 100 ms |
| Matière autour d'un perçage, comparée au calcul à la main | 0,2 % | 5 % |
| Images par seconde, 20 éléments, puis en tirant une poignée | 60 et 52 | 30 |
| Réponse de l'API pendant le contrôle le plus long | 31 ms au pire | 200 ms |
| Suite rapide du backend | 55 s | 60 s |

- **Suite rapide** : elle prenait 61 s. Un test de plus de 2 s est passé dans les tests lents, et la question « quel processus travaille ? » ne coûte plus 0,3 s à chaque fois.
- **Couverture** : `engine/` 99 %, `app/` 94 %.
- **Limites des features 002 et 003, à mesurer de nouveau quand le PC ira à pleine vitesse** : `plate_500` s'affiche en 7,0 s et son projet s'ouvre en 6,5 s, pour 5 s demandées. Le code n'est pas en cause : dans les mêmes conditions, `main` et cette branche importent la pièce en 6,6 s en moyenne tous les deux.
