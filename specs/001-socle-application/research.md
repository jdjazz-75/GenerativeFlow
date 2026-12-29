# Recherche : Socle de l'application

Versions vérifiées le 2026-12-29 sur la machine de référence (Python 3.13.16, Node 22.17.0, npm 11.6.0, PowerShell 5.1).

## R1. Port et adresse

- **Décision** : `127.0.0.1:8421`, puis 8422 à 8430. Un port est écarté s'il figure dans la liste des ports en écoute (psutil) ou si l'ouverture exclusive échoue. La socket est ouverte par le lanceur, puis confiée à Uvicorn.
- **Pourquoi** : mesuré sur ce PC, Windows accepte de s'attacher à `127.0.0.1:port` alors qu'un autre logiciel écoute déjà sur `0.0.0.0:port`. L'échec d'ouverture ne suffit donc pas à détecter un port occupé. Garder la socket ouverte évite qu'un autre logiciel prenne le port entre le contrôle et le démarrage.
- **Écarté** : 8000 (utilisé par OsteoFlow) ; un port aléatoire (adresse différente à chaque fois, impossible à mettre en favori) ; une tentative de connexion (jusqu'à 2 s par port fermé sous Windows).

## R2. Instance unique

- **Décision** : verrou Windows sur `runtime.lock` (`msvcrt.locking`), tenu pendant toute la vie du serveur. `runtime.json` donne le port. Un second lancement qui n'obtient pas le verrou attend que l'application réponde (15 s au plus), ouvre un onglet et se termine.
- **Pourquoi** : Windows libère le verrou même après un plantage, donc aucun fichier périmé ne bloque le démarrage. Un double-clic répété est réglé, et aucun autre logiciel ne peut être pris pour GenerativeFlow.
- **Écarté** : fichier de PID (périmé après un plantage, PID réutilisé) ; interroger le port (ambigu si un autre logiciel répond).

## R3. Arrêt sans processus restant

- **Décision** : tout tourne dans la même console, que Windows ferme avec tous ses processus. En complément, le processus de calcul surveille son parent et se termine dès qu'il disparaît.
- **Pourquoi** : mesuré, l'enfant s'arrête 0,02 s après la mort du parent, même au milieu d'un calcul Python.
- **Limite connue** : du code natif qui garde le verrou global de Python retarde cet arrêt jusqu'à son retour. À revérifier en feature 002 avec le noyau CAO, si le serveur est tué autrement que par la fermeture de la fenêtre.
- **Écarté** : objet « Job » de Windows par ctypes, plus lourd pour le même résultat ici.

## R4. Rien dans la console pendant l'exécution

- **Décision** : après le message d'accueil, le serveur n'écrit que dans le journal.
- **Pourquoi** : sous Windows, un clic dans la fenêtre de commande la met en mode sélection et bloque toute écriture. Un serveur qui y écrit se fige.

## R5. Flux d'événements

- **Décision** : `GET /api/events` avec le SSE natif de FastAPI (`fastapi.sse`). Chaque message contient l'état complet. Envoi à chaque changement, regroupé à 10 par seconde, et au moins une fois par seconde.
- **Pourquoi** : aucun rattrapage à gérer. Le même message sert de battement de cœur : sans message pendant 4 s, ou dès la coupure de la connexion, l'interface déclare le moteur perdu (SC-006).
- **Reconnexion** : gérée par le frontend, toutes les secondes, au lieu de celle d'`EventSource`, qui abandonne définitivement dans certains cas (réponse 502 du relais de Vite, par exemple).
- **Limite connue** : un navigateur ouvre 6 connexions par adresse, et chaque onglet en occupe une. Au-delà de 5 onglets, les suivants restent en attente.
- **Écarté** : WebSocket (échange dans les deux sens inutile) ; interrogation périodique (moins réactive).

## R6. Processus de calcul

- **Décision** : un processus `spawn` lancé au démarrage du serveur et réutilisé. Un `Pipe` et un `Event` d'annulation neufs pour chaque processus. Un fil de surveillance attend à la fois les messages et la fin du processus.
- **Pourquoi** : un processus déjà prêt évite de recharger le moteur à chaque calcul (plusieurs secondes avec build123d et Numba). `terminate()` peut corrompre un canal partagé, donc on ne le réutilise pas.
- **Annulation** : l'événement est consulté par le moteur ; sans réponse au bout de 1,5 s, le processus est arrêté et remplacé.
- **Fils de calcul** : `NUMBA_NUM_THREADS`, `OMP_NUM_THREADS` et `OPENBLAS_NUM_THREADS` fixés à (fils - 2) avant tout import du moteur.
- **Écarté** : `ProcessPoolExecutor` (pas d'arrêt forcé d'une tâche, et un plantage condamne le groupe) ; Celery ou équivalent (principe I).

## R7. Sécurité locale

- **Décision** : en-tête `Host` limité à `127.0.0.1` et `localhost` ; toute requête de modification dont l'en-tête `Origin` ne correspond pas à `Host` est refusée ; aucun CORS.
- **Pourquoi** : une page web ouverte dans le même navigateur peut envoyer des requêtes à `127.0.0.1`. Le contrôle de `Host` bloque le détournement par DNS, celui d'`Origin` les envois depuis un autre site.
- **Affichage dans une autre page** : interdit par les en-têtes `Content-Security-Policy: frame-ancestors 'none'` et `X-Frame-Options: DENY`. Constaté sans eux : une page étrangère affichait l'application dans un cadre, et un clic y lançait un traitement.
- **Dossier du journal** : l'ouverture ne prend aucun chemin en paramètre.

## R8. Préférences

- **Décision** : `preferences.json` côté serveur, lu avant le premier affichage.
- **Pourquoi** : le stockage du navigateur est lié à l'adresse. Avec un port de repli, langue et thème seraient perdus (FR-029).
- **Fichier illisible** : valeurs par défaut, avertissement dans le journal. Une préférence absente du fichier, ajoutée par une version plus récente, prend sa valeur par défaut sans perdre les autres.
- **Enregistrement** : 300 ms après le dernier changement, ou aussitôt quand la page se ferme. Un changement fait pendant que le moteur est arrêté est envoyé à son retour. Un onglet qui redevient visible relit les préférences, sinon il écraserait plus tard celles d'un autre onglet.
- **Premier affichage** : rien n'est dessiné avant la lecture des préférences. Le dernier thème affiché est aussi gardé dans le navigateur, seulement pour éviter un éclair blanc en thème sombre.

## R9. Service de l'interface

- **Décision** : FastAPI sert `frontend/dist`. `index.html` n'est jamais mis en cache ; les fichiers au nom haché le sont sans limite. Le type MIME de `.js` est fixé dans le code.
- **Pourquoi** : sous Windows, Python lit les types MIME dans le registre, et certains logiciels y associent `.js` à du texte. Le navigateur refuse alors les modules et la page reste blanche.

## R10. Vue 3D

- **Navigation** : `OrbitControls` de three.js, bouton du milieu en mode déplacement. Ce contrôle passe de lui-même en rotation quand Maj est enfoncé, ce qui donne exactement les gestes de Fusion. `zoomToCursor` activé, axe vertical Z.
- **Cube de vue** : composant maison. Celui de drei suppose Y vers le haut : ses libellés seraient couchés. L'animation passe par le contrôleur de caméra de l'application, qui sert aussi à F6 et à la vue de départ.
- **Forme du cube** : dé de 64 px, arêtes finement arrondies et coins coupés par un petit biseau plat. Une seule formule (`cubeShape.ts`) donne la surface ; l'ombrage la reprend au pixel près (`CubeMaterial.tsx`), sans facette visible. `RoundedBox` de drei arrondit les coins au lieu de les couper, et une première version en 26 morceaux aux arrondis de 10 px a été jugée trop grossière à l'essai.
- **Sélection sur le cube** : teinte claire qui s'estompe vers le milieu de la zone, avec un liseré d'environ un pixel. Les zones des coins s'arrêtent là où finit le biseau.
- **Lisibilité du cube** : la lumière est fixe par rapport à l'écran et reste entre deux couleurs du thème, `--app-cube` et `--app-cube-shade`, choisies pour garder un contraste d'au moins 4,5 avec le nom des faces.
- **Glisser le cube** : même rotation que Maj + bouton du milieu, avec Z toujours vertical, mais réglée pour que l'arête saisie reste sous le curseur (environ 70 px de souris pour un quart de tour). Moins de 3 px de mouvement compte comme un clic. `OrbitControls` est suspendu pendant le geste : en mode « Tourner », la vue tournerait deux fois.
- **Grille** : pas adaptatif (1, 2, 5, 10, 20, 50 mm…) selon la distance, avec graduations chiffrées.
- **Textes 3D** : dessinés sur un canevas avec la police système. Le composant `Text` de drei télécharge une police sur internet, ce qui violerait FR-007.
- **Double-clic du milieu** : détecté par l'intervalle entre deux appuis ; l'événement `dblclick` ne concerne que le bouton gauche.
- **Rendu à la demande** : aucune image calculée quand rien ne bouge.
- **Carte graphique qui redémarre** : le navigateur retire puis rend le contexte graphique. three.js se remet en état, mais personne ne demande de nouvelle image : la vue le fait, et affiche un message en attendant.
- **Taille de la vue** : `resize={{ debounce: 0 }}` sur le `Canvas`. Par défaut, la vue attend 50 ms sans mouvement avant de suivre le bord d'un panneau (mesuré : jusqu'à 160 px de retard).

## R11. Installation

- **Décision** : `install.bat`, relançable, crée l'environnement Python, installe les versions figées, installe et construit le frontend. Il écrit l'empreinte de `requirements.lock` ; le lanceur la compare au démarrage. Le lanceur vérifie aussi que l'interface construite n'est pas plus ancienne que ses sources, images de `public/` comprises.
- **Pourquoi** : FR-002 demande **la** commande à lancer. Une seule commande règle tous les cas, y compris après l'ajout de dépendances par une feature suivante.
- **Écarté** : installation du backend comme paquet (chemins avec accents, deux paquets à la racine) ; construction automatique au démarrage (dépasserait les 10 s).

## R12. Messages de la fenêtre de commande

- **Décision** : textes courts en français et en anglais dans `launcher/messages.py`, choisis selon les préférences.
- **Pourquoi** : seule exception à la règle « le texte vient du frontend », puisqu'il n'y a pas encore d'interface à ce moment. `start.ps1` et `install.ps1` n'utilisent pas d'accents : PowerShell 5.1 les lit mal sans marque d'encodage.
- **Échec du démarrage** : le journal s'ouvre avant le serveur. Une erreur imprévue y est notée en détail, et la fenêtre dit seulement ce qui bloque et quoi faire.

## R13. Tests

- **Décision** : Playwright pilote Edge, déjà présent sur Windows, au lieu de télécharger un navigateur. Il teste la version construite, servie par `python -m app` avec un dossier de données temporaire.
- **Parcours en parallèle** : trois applications de test tournent ensemble sur les ports 8421 à 8430. Une seule à la fois peut démarrer, être arrêtée ou se fermer ; sinon, une page se reconnecte à l'application d'un autre parcours (constaté).
- **Couverture** : le processus de calcul est arrêté d'un coup, donc jamais mesuré. `engine/` a ses propres tests, par appel direct.
- **Variables d'environnement** : `GENERATIVEFLOW_DATA_DIR` et `GENERATIVEFLOW_NO_BROWSER`.

## R14. Écran d'accueil

- **Décision** : le lanceur ouvre `/#start`. L'interface affiche l'image par-dessus elle-même pendant 5 s, puis oublie cette marque.
- **Pourquoi** : seul le lanceur sait qu'il s'agit d'un démarrage. Recharger la page ou ouvrir un second onglet ne passe pas par cette marque, donc un traitement en cours n'est jamais recouvert. La partie après `#` n'est pas envoyée au serveur.
- **Durée** : comptée à partir de l'affichage de l'image. Si l'image manque, l'interface apparaît aussitôt.
- **Images** : WebP de 171 Ko, tirée de l'original de 1,8 Mo gardé dans `docs/images/`, qui n'est pas servi par l'application.
- **Écarté** : une image affichée par PowerShell avant le navigateur (visible 1 à 2 s seulement, et une fenêtre de plus à gérer).
