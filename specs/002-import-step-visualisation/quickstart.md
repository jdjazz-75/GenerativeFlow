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

À compléter à la fin de la feature.
