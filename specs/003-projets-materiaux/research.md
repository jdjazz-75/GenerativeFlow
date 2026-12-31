# Recherche : Projets et matériaux

Mesures faites le 2026-12-30 sur la machine de référence, avec Python 3.13 et send2trash 2.2.0.

## R1. Rouvrir la pièce

- **Décision** : ouvrir un projet copie `model.step` dans un dossier de séance et lance le traitement de la feature 002, avec le solide et l'unité enregistrés. Nouveau type de traitement `open_project`, même fonction du moteur, pour que la barre d'état dise « Ouverture ».
- **Pourquoi** : un seul chemin vers une pièce affichée, avec sa progression, son annulation et ses contrôles de fichier abîmé. Durée mesurée dans la feature 002 : 0,6 s pour 200 faces, 1,8 s pour 490, pour une limite de 5 s (SC-005).
- **Écarté** : garder le maillage dans le projet. L'ouverture serait immédiate, mais il faudrait savoir quand ce maillage est périmé, après chaque évolution du moteur.
- **Résultat inattendu** : si le fichier contient maintenant plusieurs solides alors que le projet n'en a pas choisi, la pièce n'est plus celle du projet. L'ouverture échoue avec `step_unreadable`, comme pour une pièce illisible : dans les deux cas, l'interface dit de remettre le fichier d'origine dans le dossier du projet.

## R2. Écriture sûre

- **Décision** : `write_atomically` existe déjà (fichier temporaire, puis remplacement, avec attente si un autre programme lit le fichier). Elle force maintenant l'écriture sur le disque avant le remplacement.
- **Pourquoi** : sans cela, une coupure de courant peut laisser un fichier au bon nom mais vide. Coût mesuré : 1,3 ms au lieu de 0,5 ms.
- **Dossier disparu** : `write_atomically` crée les dossiers manquants. Pour un projet, l'existence du dossier est contrôlée avant : un dossier supprimé dans l'explorateur ne doit pas renaître à moitié.
- **Dernier enregistrement** : l'ancien contenu est écrit dans `project.previous.json` avant le nouveau. Il vient de la mémoire, pas du disque : un fichier abîmé n'écrase jamais une bonne copie.
- **Lecture** : `utf-8-sig`, pour accepter un fichier réenregistré par un éditeur qui ajoute une marque d'encodage.

## R3. Création d'un projet

- **Décision** : préparer le dossier complet sous un nom de travail (`.generativeflow-<identifiant>`) dans le dossier des projets, puis le renommer. Même méthode pour dupliquer.
- **Pourquoi** : renommer est la seule opération qui fait apparaître un dossier entier d'un coup. Un arrêt au milieu laisse un dossier de travail, ignoré par l'accueil et effacé à la création suivante.
- **Quand** : dans la fonction de fin du traitement (feature 002, R11), avant l'installation de la pièce. Échec ou annulation : rien n'a été créé.
- **Durée** : copier un STEP de 200 Mo, le maximum accepté, prend 0,10 s. Cela reste donc hors du processus de calcul, comme la copie d'un projet. À revoir quand `results\` contiendra de gros fichiers.
- **Échec de la création** (disque plein, dossier inaccessible) : le traitement est annoncé en échec avec le vrai code. `JobManager._end` reprend donc le code d'une `AppError`, au lieu de `job_failed`.

## R4. Noms

- **Décision** : nos propres règles, dans une seule fonction qui rend la raison du refus : vide, caractère interdit (`< > : " / \ | ? *` et caractères de contrôle), nom réservé, point ou espace final, plus de 100 caractères, déjà pris.
- **Pourquoi** : constaté sur Windows 11, créer un dossier `CON` ou `nul.txt` réussit, mais d'autres programmes ne savent pas l'ouvrir. `essai.` devient `essai` sans rien dire. `os.path.isreserved` reconnaît les noms réservés, mais pas `a:b`.
- **100 caractères** : un chemin complet est limité à 260, et le dossier Documents peut être long.
- **Majuscules** : Windows refuse lui-même un nom qui ne diffère que par elles. Changer seulement les majuscules d'un projet fonctionne.
- **Import** : caractères interdits remplacés par `_`, fin nettoyée, nom réservé complété par `_`, puis ` (2)`, ` (3)`… tant que le nom est pris.
- **Accents** : les noms sont ramenés à une seule écriture (NFC), à l'import comme au renommage. Sans cela, deux « Équerre » identiques à l'œil pourraient coexister.

## R5. Rester dans le dossier des projets

- **Décision** : un nom reçu par l'API doit être exactement celui d'une entrée du dossier des projets. Il n'est jamais assemblé en chemin avant ce contrôle.
- **Pourquoi** : `..\..\autre` ne peut pas correspondre à une entrée. Il n'y a aucune règle à contourner.
- **Transport** : le nom voyage dans le corps ou les paramètres d'une demande, jamais dans le chemin de l'adresse, où `%` et `#` posent problème.
- **Reconnaître un projet** : un dossier qui contient `project.json` ou `project.previous.json`. Tout le reste est ignoré, et ne peut être ni renommé, ni copié, ni supprimé.
- **Copie en cours de travail** : dupliquer ne bloque rien. Chaque fichier est remplacé d'un coup à l'enregistrement, donc chaque fichier copié est entier.

## R6. Dossier Documents

- **Décision** : `SHGetKnownFolderPath`, par `ctypes`, qui suit la redirection vers OneDrive. En cas d'échec, `Documents` du dossier de l'utilisateur.
- **Protection contre les rançongiciels** : l'accès contrôlé aux dossiers, désactivé par défaut dans Windows, bloque `python.exe` dans les Documents. Créer un dossier y échoue avec l'erreur 2 (« introuvable ») alors que le parent existe ; un disque absent donne l'erreur 3. Constaté sur le PC de l'utilisateur au premier essai. L'erreur `projects_folder_protected` l'explique.
- **Emplacement choisi** : gardé dans `projects.json` (`{ "folder": … }`), dans le dossier de données. Vide : l'emplacement par défaut, recalculé à chaque lancement. Un fichier abîmé ramène à l'emplacement par défaut, avec une ligne dans le journal. Un fichier tenu par un autre programme est attendu 2 s au plus.
- **Essai avant de changer** : un dossier de travail y est créé puis retiré. Un dossier protégé, un disque absent ou un fichier sont ainsi refusés tout de suite. Un dossier qui n'existe pas est créé.
- **Emplacement disparu** : un emplacement choisi a existé. S'il manque, il est dit inaccessible, jamais vide : ses projets ne sont pas perdus. L'emplacement par défaut peut manquer avant le premier projet, mais pas le dossier Documents qui le contient.
- **Essais** : si `GENERATIVEFLOW_DATA_DIR` est défini, les projets vont par défaut dans son sous-dossier `projects`. Un test ne touche donc jamais aux Documents.
- **Saisie** : un champ où coller un chemin, guillemets de l'explorateur acceptés. Une page web ne peut pas obtenir le chemin d'un dossier, et une fenêtre ouverte par le serveur apparaîtrait derrière le navigateur.
- **Changer d'emplacement** ferme le projet ouvert, après l'avoir enregistré : le projet ouvert est ainsi toujours dans la liste affichée.

## R7. Corbeille

- **Décision** : `send2trash`, seulement si le disque a une corbeille active : disque fixe (`GetDriveType`), corbeille non désactivée pour ce volume (valeur `NukeOnDelete` du registre) ni par une stratégie (`NoRecycleFiles`), et assez grande (`MaxCapacity`). Sinon `recycle_bin_unavailable`, et rien n'est touché.
- **Pourquoi** : lu dans son code, `send2trash` demande à Windows de ne poser aucune question. Sur une clé USB ou un dossier réseau, Windows efface alors définitivement, sans erreur.
- **Constaté** : 0,11 s, utilisable depuis un fil du serveur. Si un fichier du dossier est ouvert ailleurs, la suppression échoue et tout reste en place.
- **Essais** : la corbeille est remplacée par le sous-dossier `recycled` du dossier de données, si `GENERATIVEFLOW_DATA_DIR` est défini et dans tous les tests. Un seul essai réel, à la main, dans `quickstart.md`.

## R8. Projet ouvert et onglets

- **Décision** : le serveur tient le projet ouvert (`Workspace`). `project_revision` rejoint `model_revision` dans le flux d'événements. L'interface relit `/api/project` et `/api/projects` quand il change.
- **Conflit** : le contenu porte sa propre révision, séparée. L'envoi donne l'identifiant d'ouverture et la révision de départ. S'ils ne correspondent plus, réponse `project_changed`, et l'onglet reprend l'état du serveur.
- **Pourquoi une révision séparée** : corriger l'unité modifie aussi le projet. Une note écrite pendant ce traitement ne doit pas être refusée.
- **Verrous** : `Workspace` ne garde jamais son verrou en appelant `JobManager`. La fin d'un traitement prend les deux dans l'ordre inverse, ce qui bloquerait tout.
- **Pendant un traitement** : ouvrir, fermer, renommer, supprimer et changer d'emplacement sont refusés (`job_busy`). Écrire la note ou changer l'étude reste possible.
- **Redémarrage du moteur** : aucun projet n'est ouvert. L'onglet resté ouvert montre l'accueil, avec le projet en tête. Les modifications sont grisées tant que le moteur est arrêté : au plus 1 s de travail est perdue.

## R9. Enregistrement automatique

- **Décision** : le contenu modifiable vit dans un store Zustand, avec un indicateur « pas encore enregistré ». L'envoi part 1 s après le premier changement, et tout de suite avant une action sur le projet ou quand la page est masquée. En cas d'échec : nouvel essai toutes les 2 s, et la barre d'état dit pourquoi.
- **Réutilisé** : la méthode de `lib/preferences/sync.ts`, éprouvée par ses tests.
- **Moment** : la minuterie ne repart pas à zéro à chaque frappe.

## R10. Annuler et rétablir

- **Décision** : deux piles d'études complètes dans le même store, limitées à 100 états. Annuler échange l'étude en cours avec le sommet de la pile, puis suit l'enregistrement habituel.
- **Pourquoi** : une étude est un petit objet. Garder des états entiers évite d'écrire l'inverse de chaque action, y compris pour les fixations et les efforts de la feature 004.
- **Vidé** : à l'ouverture d'un projet, et quand un autre onglet a changé l'étude. Une note, un nom ou une unité changés ailleurs le laissent intact : les valeurs de l'étude sont comparées, sans tenir compte de l'ordre des champs.
- **Clavier** : ignoré dans un champ de saisie, où le navigateur annule déjà la frappe. `Ctrl + Maj + Z` rétablit aussi.
- **Constaté dans Edge** : hors d'un champ, `Ctrl + Z` annule la dernière frappe de la page, donc la note. L'application l'en empêche, même quand elle n'a rien à annuler.
- **Libellés** : « Annuler la modification » et « Rétablir la modification ». « Annuler » seul arrête déjà un traitement ou ferme un panneau.

## R11. Matières

- **Décision** : `materials.json`, dans le dossier de données, contient toutes les matières. PLA et PETG y sont ajoutés s'ils manquent. Les valeurs de départ sont dans le code.
- **Identité** : le nom, sans tenir compte des majuscules ni de la façon dont un accent est codé.
- **Fichier abîmé** : renommé `materials.damaged.json`, valeurs de départ, et un message dans la bibliothèque jusqu'à la première modification. Un fichier seulement tenu par un autre programme n'est jamais remplacé.
- **Nouveau projet** : il prend le PLA de la bibliothèque, donc avec les valeurs de l'utilisateur.
- **Bornes** : la limite impossible est dans le schéma, donc refusée par l'API. La limite de plausibilité avertit seulement ; elle est dans l'interface, car elle ne bloque rien.
- **Bornes choisies** : du TPU souple (environ 20 MPa) au composite chargé en fibres. Une valeur en GPa, en kg/m³ ou en fraction tombe toujours dehors.
- **Écart avec un projet** : comparé dans l'interface, sur les cinq valeurs, sans la note. Matière absente de la bibliothèque : rien à proposer, le choix l'affiche comme absente.
- **Nouvelle matière** : le formulaire est vide. Une valeur proposée pourrait passer pour une mesure. Pour partir de valeurs connues, dupliquer.
- **Messages d'un champ** : une icône et un contour, sans rouge ni orange, réservés aux zones de la pièce.

## R12. Vignette

- **Décision** : image de 320 × 200, prise par la vue 3D quand le serveur dit que le projet n'en a pas. La pièce est dessinée seule, dans une image à part : orientation de départ, matière neutre, fond transparent.
- **Pourquoi** : copier la vue affichée prendrait aussi la grille, le cube, la sélection et le plan de coupe. Le fond transparent convient aux deux thèmes.
- **Rattachée à la pièce, pas au projet** : le serveur annonce le nouveau projet un instant avant que la vue ne montre sa pièce. La vue enverrait sinon l'image de la pièce précédente. `OpenProject` donne donc `part_id`, et l'image n'est acceptée que pour cette pièce.
- **Renouvelée** quand la pièce change : le serveur efface l'ancienne. Une image manquante ou abîmée est refaite à l'ouverture suivante.
- **Dessin** : par le moteur de rendu déjà ouvert, dans une cible à part. Un second contexte graphique coûterait un chargement complet de la pièce.
- **Sans carte graphique** : pas de vignette, l'accueil montre une icône.

## R13. Accueil

- **Décision** : l'accueil remplace l'espace de travail quand aucun projet n'est ouvert et qu'aucun choix de solide n'est en attente. La vue 3D n'est créée qu'à l'ouverture d'un projet.
- **Lecture** : 56 ms pour 100 projets. Les vignettes sont chargées par le navigateur quand elles deviennent visibles.
- **Projet ajouté à la main** : la liste est relue quand la fenêtre du navigateur redevient active.
- **Tri** : `modified_at` de `project.json`, puis nom. Pour un projet endommagé : date du fichier.

## R14. Versions

- **Décision** : `schema_version` est un entier. Une table associe à chaque ancienne version la fonction qui mène à la suivante. À la liste, la mise à jour se fait en mémoire. À l'ouverture, l'ancien fichier est copié en `project.v<n>.json`, puis le nouveau est écrit, seulement si l'ouverture a réussi : annulée ou échouée, elle ne modifie rien.
- **Version plus récente** : seuls le nom et la date du fichier sont montrés. Rien d'autre n'est interprété.
- **Quand changer de version** : seulement si un ancien fichier ne se lit plus tel quel. Un champ ajouté avec une valeur par défaut ne change pas la version.
