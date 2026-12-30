# Validation : Import STEP et visualisation

## Préparer

```powershell
.\install.bat                                                        # nouvelles dépendances : quelques minutes
cd backend
.\.venv\Scripts\python.exe tests\fixtures\make_parts.py $env:TEMP\pieces   # pièces d'essai
```

Prévoir aussi une vraie pièce exportée de Fusion en STEP, avec ses dimensions et son volume relevés dans Fusion.

## Contrôles automatiques

Les commandes sont celles de la [feature 001](../001-socle-application/quickstart.md#contrôles-automatiques).

## Contrôles à la main

| # | Action | Attendu | Couvre |
|---|---|---|---|
| 1 | Importer la pièce de Fusion par le bouton | Progression, pièce cadrée, arêtes visibles ; dimensions à 0,05 mm et volume à 0,1 % de Fusion | US1, SC-001, SC-009 |
| 2 | Déposer `bracket.step` dans la vue 3D, puis à côté de la vue | Pièce remplacée ; à côté, rien ne se passe et l'application reste ouverte | FR-001 |
| 3 | Importer `plate_200.step`, chronomètre en main | Moins de 5 s | SC-002 |
| 4 | Passer par les trois modes d'affichage | La vue ne bouge pas | FR-015 |
| 5 | Importer un STL, `text.step`, `open_shell.step` | Trois messages différents, chacun dit quoi faire ; la pièce précédente reste | FR-003, FR-006, FR-010, FR-011, SC-004 |
| 6 | Importer `two_solids.step`, survoler la liste puis la vue, choisir, OK | Mise en évidence des deux côtés, seul le solide choisi est importé | FR-005 |
| 7 | Recommencer, puis Annuler | La pièce précédente revient | FR-010 |
| 8 | Importer `inches.step` | 25,4 × 50,8 × 76,2 mm | FR-007 |
| 9 | Importer `huge.step`, puis choisir « cm » | Avertissement, puis pièce dix fois plus grande et toujours signalée ; « mm » revient à la taille lue | FR-008 |
| 10 | Importer un gros fichier et annuler pendant la lecture | Arrêt en moins de 2 s, pièce précédente intacte | FR-009, SC-005 |
| 11 | Recharger la page, ouvrir un second onglet | La pièce est toujours là | FR-013 |
| 12 | Dans `drilled_block.step`, cliquer sur un perçage de 5 mm, puis Ctrl + clic sur un plat | Diamètre 5 mm ; puis deux éléments et leur aire totale | US2, SC-003 |
| 13 | Cliquer sur un groupe de la liste des perçages | Les perçages du groupe sont sélectionnés dans la vue | FR-025 |
| 14 | Activer le plan de coupe, passer par X, Y, Z, le déplacer, l'inverser | Fond du perçage borgne visible, matière tranchée pleine | US3 |
| 15 | Clic droit sur un perçage : semblables ; sur un plat de `fillets.step` : tangentes | Seuls les perçages de même diamètre ; congés et flancs reliés | US4 |
| 16 | Passer en anglais et en thème sombre, refaire 5, 6 et 12 | Aucun texte français, couleurs lisibles | FR-031 |

## Mesures

Faites le 2026-12-30 sur la machine de référence (Ryzen AI 7 350, Windows 11). Les 16 contrôles ont été rejoués par script dans Edge, sur une copie neuve du dépôt installée par `install.bat`, et leurs images regardées.

| # | Attendu | Obtenu |
|---|---|---|
| `install.bat`, copie neuve | Installation terminée | 104 s, dans un dossier avec espace et accent |
| 1 | Mesures de Fusion | **À comparer à la main**, voir le tableau suivant |
| 2 | Importé dans la vue, ignoré à côté | Oui |
| 3 | Moins de 5 s | 0,6 s pour 200 faces, 1,8 s pour 490. Juste après un arrêt forcé du calcul, 490 faces demandent 3,6 à 3,9 s, et 4,6 s quand le PC tourne au ralenti |
| 4 | La vue ne bouge pas | Oui |
| 5 | Trois messages, pièce gardée | Oui, fichiers vide et tronqué compris ; l'import valable suivant prend 0,2 s |
| 6, 7 | Solide choisi seul importé ; Annuler rend la pièce précédente | Oui |
| 8 | 25,4 × 50,8 × 76,2 mm | Oui |
| 9 | Dix fois plus grande, puis taille lue | 20 000 × 10 000 × 5 000 mm, toujours signalée, puis 2 000 × 1 000 × 500 mm |
| 10 | Moins de 2 s | 1,8 s, pendant la lecture d'une pièce de 2 031 faces |
| 11 | La pièce est toujours là | Oui, après rechargement et dans un second onglet |
| 12 | 5 mm, puis deux éléments | Oui, 3 310,74 mm² au total |
| 13 | Groupe sélectionné dans la vue | Oui, 3 perçages |
| 14 | Fond du perçage borgne visible, matière pleine | Oui, sur les trois axes |
| 15 | Même diamètre seulement ; congés et flancs reliés | 3 perçages ; 17 faces |
| 16 | Aucun texte français, couleurs lisibles | Oui |

Pièces réelles, à comparer avec Fusion (contrôle 1) :

| Fichier | Dimensions (mm) | Volume (cm³) | Faces | Perçages |
|---|---|---|---|---|
| `LapTop-V4.step` | 74,4 × 29 × 30 | 28,5 | 59 | 1 |
| `corner.step` | 80,729 × 89,073 × 30 | 57,16 | 76 | 4 |
| `ukulele.step` | 56,667 × 30 × 80 | 38,916 | 127 | 2 |

- **Vue 3D avec 500 000 triangles** (au moins 30 images/s) : 60 images/s, plan de coupe compris. Surbrillance et déplacement du plan en 33 ms, 34 ms au pire.
- **Tests**, tous réussis : 238 rapides (60 s au plus) et 13 lents pour le backend, 157 pour l'interface, 64 parcours dans Edge. Ceux qui mesurent une durée demandent un PC froid : à chaud, il calcule jusqu'à 2,5 fois moins vite.
- **Couverture par les tests rapides** : `engine/` 99 % (85 % visés), `app/` 90 % (75 % visés).
- **Non contrôlé** : l'accord avec les mesures de Fusion (SC-001), et la prise en main par une autre personne (SC-009).
