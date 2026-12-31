# Validation : Projets et matériaux

## Préparer

```powershell
.\install.bat                                                        # une dépendance de plus
cd backend
.\.venv\Scripts\python.exe tests\fixtures\make_parts.py $env:TEMP\pieces   # pièces d'essai
```

Pour ne pas mélanger ces essais avec de vrais projets, lancer l'application avec `GENERATIVEFLOW_DATA_DIR` sur un dossier vide : les projets vont dans son sous-dossier `projects`. Les contrôles 9 et 13 se font sans cette variable.

## Contrôles automatiques

Les commandes sont celles de la [feature 001](../001-socle-application/quickstart.md#contrôles-automatiques).

## Contrôles à la main

| # | Action | Attendu | Couvre |
|---|---|---|---|
| 1 | Lancer sans aucun projet | L'accueil explique comment commencer | US1, FR-009 |
| 2 | Importer `bracket.step`, écrire une note | Projet « bracket » ouvert ; « Enregistrement… » puis « Enregistré » | FR-001, FR-007 |
| 3 | Attendre 5 s, tuer l'application dans le Gestionnaire des tâches, relancer, ouvrir | Projet en tête de l'accueil, note et pièce intactes, en deux clics | SC-001, SC-002, SC-010 |
| 4 | Importer `tiny.step`, corriger en pouces, revenir à l'accueil, rouvrir | Bonne taille, sans question | FR-006 |
| 5 | Importer `two_solids.step`, choisir un solide, rouvrir | Le même solide ; aucun projet avant le choix | FR-002, FR-010 |
| 6 | Copier un dossier de projet dans l'explorateur, revenir au navigateur | La copie est listée et s'ouvre avec le même contenu | FR-013, SC-003 |
| 7 | Abîmer `project.json` d'un projet, retirer `model.step` d'un autre, mettre `"schema_version": 99` dans un troisième | Chacun est expliqué, les autres s'ouvrent | FR-014, FR-016, SC-006 |
| 8 | Renommer en `a/b`, `CON`, `essai.`, puis en un nom déjà pris | Quatre raisons différentes, le nom ne change pas | FR-019 |
| 9 | Renommer, dupliquer, ouvrir le dossier, supprimer | Dossier renommé, copie indépendante, projet retrouvé dans la corbeille | US3, FR-023 |
| 10 | Changer l'emplacement des projets, puis revenir à celui par défaut | La liste suit, aucun projet n'a bougé | FR-024 |
| 11 | Mettre le module du PLA à 3, puis à 3100 | Avertissement d'unité ; puis le projet ouvert signale l'écart et propose de le reprendre | US2, SC-008, SC-009 |
| 12 | Créer une matière, la choisir, faire Ctrl + Z et Ctrl + Y, dans et hors de la note | L'étude ou la saisie change, jamais les deux | US4 |
| 13 | Regarder l'emplacement par défaut dans les paramètres | Le vrai dossier Documents | FR-004 |
| 14 | Ouvrir l'accueil avec 100 projets | Moins de 2 s, vignettes comprises | US5, SC-004 |
| 15 | Ouvrir un second onglet, changer la matière dans l'un | L'autre suit | FR-012 |
| 16 | Passer en anglais et en thème sombre, refaire 1, 7, 8 et 11 | Aucun texte français, couleurs lisibles | FR-038 |

## Mesures

Rejoué le 31/12/2026 sur une copie neuve du dépôt, dans un dossier dont le chemin contient un espace et un accent. Installation complète : 125 s. Les clics sont faits par un script dans Edge, et les captures relues à l'œil.

| # | Obtenu | Conforme |
|---|---|---|
| 1 | L'accueil vide explique d'où vient un STEP et propose l'import | Oui |
| 2 | Projet créé, « Enregistrement… » puis « Enregistré » | Oui |
| 3 | Après un arrêt forcé : note, dimensions et STEP identiques, rouvert en un clic | Oui |
| 4, 5 | Unité et solide choisis retrouvés sans question ; aucun projet avant le choix | Oui |
| 6 | Copie listée au retour dans le navigateur, même contenu | Oui |
| 7 | Trois explications différentes, les autres projets s'ouvrent | Oui |
| 8 | Quatre raisons différentes, dossier inchangé | Oui |
| 9 | Trouvé dans la vraie corbeille, restauré, rouvert avec sa note | Oui |
| 10 | La liste suit, aucun projet déplacé | Oui |
| 11 | Avertissement d'unité ; projet resté à 3 000 MPa, puis 3 100 à la demande | Oui |
| 12 | Une seule des deux choses change à chaque fois | Oui |
| 13 | Le vrai dossier Documents est annoncé, rien n'y est écrit tant qu'il n'y a pas de projet | Oui |
| 14 | 0,10 à 0,37 s selon l'essai, vignettes comprises | Oui |
| 15 | L'autre onglet suit | Oui |
| 16 | Aucun texte français, couleurs lisibles | Oui |

Ouverture d'un projet de 490 faces (`plate_500`), pour une limite de 5 s (SC-005), le 30/12/2026 :

| Situation | PC reposé | PC chaud |
|---|---|---|
| Moteur déjà chargé | non mesuré | 2,9 à 4,0 s |
| Clic juste après un arrêt forcé du calcul | 4,5 s | 6,0 à 6,6 s |

- **PC chaud** : mesuré après plusieurs heures de tests. Le PC calcule alors bien moins vite (voir les mesures de la feature 002), et trois tests de durée échouent, dont deux de la 002. Ils passent tous une fois le PC reposé : les lancer en premier.
- **Pas un effet de cette feature** : à chaud, l'import de `plate_500` prend autant avec le code d'avant (5,46 et 6,47 s) qu'avec celui d'après (5,45 et 6,44 s), mesurés en alternance.

Le reste, le 31/12/2026 :

- **Tests**, tous réussis : 497 rapides en 51,6 s, PC reposé (60 s au plus), et 17 lents pour le backend ; 316 pour l'interface ; 84 parcours dans Edge, rejoués sur la copie neuve, et 4 parcours de durée. Après la phase 9 (convergence) : 501 rapides, 17 lents, 317 et 84, tous réussis ; les durées n'ont pas été mesurées de nouveau.
- **Couverture par les tests rapides** : `engine/` 99 % (85 % visés), `app/` 94 % (75 % visés).
- **Deux fenêtres côte à côte** : si la même étude est changée dans les deux en moins d'une seconde, le premier changement enregistré l'emporte et l'autre fenêtre le montre. En passant d'un onglet à l'autre, cela n'arrive pas : quitter un onglet enregistre aussitôt.
- **Non contrôlé** : l'enregistrement dans le vrai dossier Documents, pour ne pas y laisser de fichiers d'essai ; et la prise en main par une autre personne.
