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
| 1 | Double-cliquer sur `start.bat` | Interface utilisable en moins de 10 s | US1, SC-001 |
| 2 | Double-cliquer de nouveau | Nouvel onglet, une seule fenêtre reste | FR-003 |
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
