# Validation : Socle de l'application

## Préparer

```powershell
.\install.bat
```

Attendu : « Installation terminee ».

## Contrôles automatiques

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -m "not slow"      # moins de 60 s
.\.venv\Scripts\python.exe -m pytest -m slow            # lancement réel, plantages
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m mypy
cd ..\frontend
npm run typecheck
npm run lint
npm run test
npm run check:api
npm run build
npm run e2e
```

## Contrôles à la main

| # | Action | Attendu | Couvre |
|---|---|---|---|
| 1 | Double-cliquer sur `start.bat` | Écran d'accueil pendant 5 s, puis interface utilisable, le tout en moins de 10 s | US1, FR-031, SC-001 |
| 2 | Double-cliquer de nouveau | Nouvel onglet sans écran d'accueil, une seule fenêtre reste | FR-003, FR-031 |
| 3 | Lancer `py -m http.server 8421 --bind 127.0.0.1`, puis `start.bat` | La fenêtre annonce 8422, le navigateur s'ouvre dessus | FR-004 |
| 4 | Tourner, déplacer, zoomer, double-clic du milieu, F6, cube de vue (clic et glisser) | Mêmes gestes que Fusion | US2, SC-008 |
| 5 | À propos → Tester le moteur, puis Annuler dans la barre d'état | Arrêt en moins de 2 s, état « annulé » | US3, SC-003 |
| 6 | Relancer le test, tuer le processus de calcul (commande ci-dessous) | Erreur claire en moins de 3 s ; un nouveau test aboutit | SC-004 |
| 7 | Fermer la fenêtre de commande, la page restant ouverte | Bandeau en moins de 5 s, vue 3D utilisable | US4, SC-006 |
| 8 | Relancer `start.bat` | L'ancien onglet se reconnecte seul | FR-023 |
| 9 | Passer en anglais, en sombre, replier un panneau, relancer | Tout est conservé, aucun texte français | US5, US6, SC-002 |
| 10 | Fermer la fenêtre, attendre 5 s, lancer la commande de contrôle | Aucun processus | SC-005 |

Trouver les processus de l'application (contrôles 6 et 10) :

```powershell
Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
  Where-Object { $_.CommandLine -match 'GenerativeFlow|spawn_main' } |
  Select-Object ProcessId, CommandLine
```

Le processus de calcul est celui dont la commande contient `spawn_main`. L'arrêter : `Stop-Process -Id <numéro> -Force`.

## Mesures du 2026-12-29

Machine de référence (Ryzen AI 7 350, Windows 11). Les contrôles 1 à 3 et 5 à 10 ont été rejoués par script avec le vrai `start.bat`, le contrôle 4 par les parcours Playwright.

| # | Attendu | Obtenu |
|---|---|---|
| `install.bat`, copie neuve du dépôt | Installation terminée | 51 s, dans un dossier avec espace et accent |
| 1 | Moins de 10 s | 7,2 s, écran d'accueil de 5 s compris (il apparaît au bout de 1,7 s) |
| 2 | Une seule fenêtre | Second onglet en 0,8 s, aucun processus de plus |
| 3 | Port 8422 annoncé | Oui, et navigateur ouvert dessus |
| 4 | Gestes de Fusion | Oui, dans Edge et Chrome |
| 5 | Moins de 2 s | 0,13 s |
| 6 | Moins de 3 s | 0,03 s, puis un nouveau test aboutit |
| 7 | Moins de 5 s | 1,3 s, vue 3D utilisable |
| 8 | Reconnexion seule | 1,9 s après le double-clic, sans recharger la page |
| 9 | Tout est conservé | Oui, aucun texte français |
| 10 | Aucun processus | Tout est arrêté 0,1 s après la fermeture |

- **API pendant un calcul** (moins de 200 ms) : réponse la plus lente en 3,5 ms, processeur chargé à 90 %.
- **Vue 3D pendant un traitement** (au moins 30 images/s) : 60 images/s dans Edge, 54 dans Chrome.
- **Tests** : 77 rapides et 12 lents pour le backend, 66 pour l'interface, 36 parcours dans Edge et dans Chrome.
- **Couverture par les tests rapides** : `engine/` 100 % (85 % visés), `app/` 87 % (75 % visés).
- **Firefox 162** : affichage, cube de vue, gestes, thème, langue et suivi d'un traitement contrôlés par script avant l'ajout de l'écran d'accueil, sans les parcours.
- **Non contrôlé** : un vrai changement de thème dans les réglages de Windows (simulé dans Edge).
