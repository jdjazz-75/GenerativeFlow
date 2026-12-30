# Feature Specification: Projets et matériaux

**Feature Branch**: `003-projets-materiaux`

**Created**: 2026-12-30

**Status**: Draft

**Input**: `features/003-projets-materiaux/features.md`, avec le contexte commun `features/000-general/features.md`

## Résumé

L'utilisateur retrouve son travail d'une séance à l'autre sans avoir à l'enregistrer. Importer une pièce crée un projet, chaque changement est gardé, et l'accueil liste les projets au lancement. Il dispose aussi d'une petite bibliothèque de matières d'impression, qu'il peut modifier sans fausser les études déjà faites.

Dans ce document, un **projet** est un dossier qui contient une pièce et son étude. Une **étude** se limite ici à la matière choisie ; la feature 004 y ajoute les fixations, les efforts et les zones. La **bibliothèque** est la liste des matières, commune à tous les projets. L'**accueil** est l'écran qui liste les projets, à ne pas confondre avec l'image affichée pendant le démarrage.

## Clarifications

### Session 2026-12-30

- Q: Que se passe-t-il quand on importe un STEP alors qu'un projet est déjà ouvert ? → A: Un nouveau projet est créé et ouvert. Le projet précédent est gardé tel quel.
- Q: Comment proposer aux projets existants une matière modifiée dans la bibliothèque ? → A: Projet par projet. Le projet ouvert signale l'écart près de sa matière, avec un bouton pour reprendre les valeurs de la bibliothèque, annulable.
- Q: Que faire d'un nom de projet interdit par Windows ? → A: Le refuser au renommage, en disant pourquoi. Le nom du projet est toujours celui de son dossier. À l'import, où personne ne le tape, il est corrigé sans question.
- Q: Comment ouvrir un dossier de projet rangé ailleurs (clé USB, Bureau) ? → A: En le copiant dans le dossier des projets avec l'explorateur ; il apparaît alors dans l'accueil. Pas de bouton « Ouvrir un dossier ».
- Q: Quand mettre à jour un projet écrit par une version antérieure ? → A: Automatiquement, à son ouverture, en gardant l'ancien fichier avec son numéro de version. Les projets jamais rouverts ne sont pas touchés.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enregistrer et rouvrir un projet (Priority: P1)

L'utilisateur importe une pièce : un projet du même nom est créé et ouvert. Il travaille, ferme l'application, et retrouve le lendemain son projet en tête de l'accueil, tel qu'il l'a laissé.

**Why this priority**: sans enregistrement, tout est à refaire à chaque lancement. Les features suivantes demandent un travail de description trop long pour être perdu.

**Independent Test**: importer une pièce, corriger son unité, arrêter brutalement l'application, la relancer et rouvrir le projet : même pièce, mêmes mesures. Copier ensuite le dossier du projet, abîmer l'un des deux, et vérifier que l'autre s'ouvre.

**Acceptance Scenarios**:

1. **Given** l'application lancée, **When** l'interface s'affiche, **Then** l'accueil liste les projets, du plus récemment modifié au plus ancien, avec leur nom, leur note et leur date de modification.
2. **Given** aucun projet ouvert, **When** l'utilisateur importe `Équerre.step`, **Then** un projet « Équerre » est créé et ouvert, et la barre d'état indique « Enregistré ».
3. **Given** un projet ouvert, **When** il écrit une note ou corrige l'unité, **Then** la barre d'état indique que l'enregistrement est en cours, puis « Enregistré », sans action de sa part.
4. **Given** un projet enregistré, **When** l'application est arrêtée brutalement puis relancée, **Then** le projet est dans l'accueil et se rouvre avec le même contenu.
5. **Given** un projet enregistré, **When** le fichier STEP d'origine est déplacé ou supprimé, **Then** le projet s'ouvre normalement.
6. **Given** un projet dont l'unité a été corrigée ou le solide choisi parmi plusieurs, **When** il est rouvert, **Then** la pièce a la bonne taille et le bon solide, sans rien redemander.
7. **Given** un dossier de projet venu d'un autre PC et placé dans le dossier des projets, **When** l'accueil s'affiche, **Then** ce projet est listé et s'ouvre normalement.
8. **Given** un projet endommagé parmi d'autres, **When** l'accueil s'affiche, **Then** il est listé avec une explication, son dossier peut être ouvert, et les autres projets s'ouvrent.
9. **Given** un projet créé avec une version antérieure de l'application, **When** l'utilisateur l'ouvre, **Then** il s'ouvre, il est mis à jour, et une copie de l'ancien fichier reste dans son dossier.
10. **Given** un projet ouvert, **When** l'utilisateur revient à l'accueil par le menu « Projet », **Then** son travail est enregistré et il peut ouvrir un autre projet.
11. **Given** aucun projet, **When** l'accueil s'affiche, **Then** il explique comment commencer et propose d'importer un STEP.
12. **Given** un projet ouvert, **When** l'utilisateur importe un autre STEP, **Then** un nouveau projet est créé et ouvert, et le précédent reste dans l'accueil, inchangé.

---

### User Story 2 - Régler ses matières (Priority: P2)

L'utilisateur ouvre la bibliothèque depuis les paramètres, remplace les valeurs du PLA par celles de sa fiche technique, ajoute sa propre matière, et choisit celle de son projet. Une étude déjà faite garde les valeurs avec lesquelles elle a été faite.

**Why this priority**: le calcul des features 005 et 006 repose sur ces valeurs. PLA et PETG suffisent pour commencer, mais chaque filament a les siennes.

**Independent Test**: choisir le PLA dans un projet, modifier le module du PLA dans la bibliothèque, constater que le projet garde l'ancienne valeur et le signale, puis accepter la mise à jour.

**Acceptance Scenarios**:

1. **Given** un premier lancement, **When** l'utilisateur ouvre « Matériaux » depuis l'icône des paramètres, **Then** il voit PLA et PETG avec leurs valeurs de départ et la mention qu'elles sont indicatives.
2. **Given** la bibliothèque, **When** il modifie une valeur du PLA, **Then** elle est gardée après un redémarrage, et il peut revenir aux valeurs de départ.
3. **Given** la bibliothèque, **When** il crée une matière ou en duplique une, **Then** elle s'ajoute à la liste sous un nom unique et devient disponible dans les projets.
4. **Given** le formulaire d'une matière, **When** il saisit un module de 3 au lieu de 3000, **Then** un avertissement signale une erreur d'unité probable, à côté du champ.
5. **Given** le formulaire d'une matière, **When** il saisit une valeur impossible (vide, négative, coefficient de Poisson de 0,5 ou plus) ou un nom déjà pris, **Then** la matière n'est pas enregistrée et le champ en cause l'explique.
6. **Given** un nouveau projet, **When** il s'ouvre, **Then** sa matière est le PLA, et l'utilisateur peut en choisir une autre dans la bibliothèque.
7. **Given** un projet en PLA, **When** le PLA est modifié dans la bibliothèque, **Then** le projet garde ses valeurs, signale l'écart, et propose de reprendre celles de la bibliothèque.
8. **Given** un projet dont la matière a été supprimée de la bibliothèque, **When** il est ouvert, **Then** il garde cette matière et ses valeurs.

---

### User Story 3 - Ranger ses projets (Priority: P2)

L'utilisateur renomme un projet, le duplique pour essayer autre chose, ouvre son dossier ou s'en débarrasse. Il choisit aussi où les projets sont rangés.

**Why this priority**: au bout de quelques semaines, l'accueil devient illisible sans cela. Le premier usage n'en dépend pas, car les dossiers restent accessibles dans l'explorateur de Windows.

**Independent Test**: dupliquer un projet, renommer la copie, ouvrir son dossier, puis la supprimer et la retrouver dans la corbeille.

**Acceptance Scenarios**:

1. **Given** un projet, ouvert ou non, **When** l'utilisateur le renomme, **Then** l'accueil, la barre d'application et le dossier portent le nouveau nom.
2. **Given** le renommage, **When** il saisit un nom vide, déjà pris, ou refusé par Windows (`a/b`, `CON`, point final), **Then** le nom est refusé avec la raison, et le projet garde le sien.
3. **Given** un projet, **When** il le duplique, **Then** une copie complète et indépendante apparaît dans l'accueil, sous un nom unique.
4. **Given** un projet, **When** il le supprime et confirme, **Then** son dossier part dans la corbeille de Windows et il disparaît de l'accueil.
5. **Given** une suppression, **When** il renonce à la confirmation, **Then** rien ne change.
6. **Given** un projet, **When** il choisit « Ouvrir le dossier », **Then** l'explorateur de Windows s'ouvre sur ce dossier.
7. **Given** les paramètres, **When** il choisit un autre emplacement pour les projets, **Then** l'accueil liste les projets de cet emplacement, et ceux de l'ancien n'ont pas bougé.

---

### User Story 4 - Annuler et rétablir (Priority: P3)

L'utilisateur revient sur une modification de l'étude avec Ctrl + Z, et la refait avec Ctrl + Y.

**Why this priority**: l'étude n'a encore qu'un réglage. Le mécanisme doit exister avant la feature 004, où il devient indispensable.

**Independent Test**: changer 50 fois la matière du projet, tout annuler, puis tout rétablir.

**Acceptance Scenarios**:

1. **Given** une étude modifiée, **When** l'utilisateur fait Ctrl + Z ou clique sur la flèche « Annuler », **Then** l'étude revient à son état précédent, et cet état est enregistré.
2. **Given** une modification annulée, **When** il fait Ctrl + Y ou clique sur « Rétablir », **Then** elle est refaite.
3. **Given** une modification annulée, **When** il en fait une nouvelle, **Then** il n'y a plus rien à rétablir.
4. **Given** rien à annuler, **When** il regarde la flèche « Annuler », **Then** elle est grisée avec une explication.
5. **Given** le curseur dans un champ de texte, **When** il fait Ctrl + Z, **Then** seule la saisie de ce champ est annulée.
6. **Given** un projet modifié puis fermé, **When** il le rouvre, **Then** il n'y a rien à annuler.

---

### User Story 5 - Reconnaître ses projets à leur image (Priority: P3)

Chaque projet de l'accueil montre une vignette de sa pièce.

**Why this priority**: c'est un repère rapide, mais le nom et la date suffisent pour ouvrir le bon projet.

**Independent Test**: créer deux projets avec deux pièces différentes, revenir à l'accueil et les reconnaître sans lire leur nom.

**Acceptance Scenarios**:

1. **Given** un projet qui vient d'être créé, **When** l'utilisateur revient à l'accueil, **Then** la vignette montre la pièce entière.
2. **Given** un projet sans vignette ou à la vignette illisible, **When** l'accueil s'affiche, **Then** une image neutre la remplace, et le projet s'ouvre normalement.
3. **Given** une pièce dont l'unité ou le solide a changé, **When** l'utilisateur revient à l'accueil, **Then** la vignette montre la pièce actuelle.

### Edge Cases

- Un projet du même nom existe déjà à l'import : le nouveau prend un numéro, « Équerre (2) ».
- Le nom du fichier STEP ne convient pas à un dossier Windows (point ou espace final, nom réservé, longueur) : le projet prend le nom le plus proche qui convienne, sans bloquer l'import.
- Deux noms ne diffèrent que par les majuscules : Windows les confond, ils sont donc considérés comme identiques.
- L'import qui devait créer un projet est refusé, échoue ou est annulé : aucun projet n'est créé et aucun dossier ne reste.
- Le fichier importé contient plusieurs solides : le projet n'est créé qu'une fois le solide choisi.
- L'application est arrêtée pendant un enregistrement : le projet se rouvre dans son état précédent ou dans le nouveau, jamais entre les deux.
- L'enregistrement échoue (disque plein, dossier retiré, fichier retenu par un autre programme) : la barre d'état l'indique avec la raison, l'application réessaie, et rien n'est perdu tant qu'elle reste ouverte.
- Le dossier du projet ouvert est supprimé ou renommé depuis l'explorateur : l'application l'explique, sans recréer un dossier incomplet.
- La pièce d'un projet manque ou est illisible : le projet est signalé comme endommagé, au plus tard à son ouverture, et l'accueil reste utilisable.
- Un projet vient d'une version plus récente de l'application : il est listé avec le conseil de mettre l'application à jour, et n'est pas modifié.
- Le dossier des projets contient d'autres dossiers ou fichiers : ils sont ignorés et jamais modifiés.
- Le dossier des projets n'existe pas : il est créé au premier projet. S'il est inaccessible (disque débranché), l'accueil l'explique et propose de changer l'emplacement.
- Le dossier Documents est redirigé, par exemple vers OneDrive : c'est bien là que les projets sont rangés.
- Un projet est supprimé alors qu'il est ouvert : il est fermé et l'accueil s'affiche.
- La corbeille n'existe pas à cet emplacement (clé USB, dossier réseau) : la suppression est refusée avec une explication, et le projet reste en place.
- Un traitement est en cours : ouvrir, renommer ou supprimer le projet concerné est grisé avec une explication.
- Deux onglets sont ouverts : ils montrent le même projet et le même état, et un onglet en retard n'écrase pas un changement plus récent.
- La page est rechargée : le projet ouvert reste ouvert.
- Le fichier de la bibliothèque est abîmé : l'application démarre avec PLA et PETG aux valeurs de départ, garde l'ancien fichier de côté et le signale.
- La saisie d'une matière utilise une virgule ou un point : les deux sont acceptés.

## Requirements *(mandatory)*

### Functional Requirements

**Projets : créer, enregistrer, rouvrir**

- **FR-001** : Importer un STEP sans projet ouvert DOIT créer un projet du même nom que le fichier, puis l'ouvrir. Si ce nom est pris ou ne convient pas à un dossier Windows, un nom proche et unique DOIT être choisi sans question.
- **FR-002** : Aucun projet ni dossier NE DOIT rester d'un import refusé, échoué ou annulé.
- **FR-003** : Importer un STEP quand un projet est ouvert DOIT créer un nouveau projet et l'ouvrir. Le projet précédent NE DOIT PAS être modifié.
- **FR-004** : Un projet DOIT être un dossier autonome, rangé par défaut dans le dossier `GenerativeFlow` des Documents de l'utilisateur, là où Windows les place réellement.
- **FR-005** : Le fichier STEP d'origine DOIT être copié dans le projet. Déplacer, modifier ou supprimer l'original NE DOIT rien changer au projet.
- **FR-006** : Un projet DOIT conserver : la pièce, son nom de fichier, le solide choisi, l'unité corrigée, l'étude, la note, la date de dernière modification et la vignette.
- **FR-007** : Chaque modification DOIT être enregistrée automatiquement. La barre d'état DOIT indiquer « Enregistré », l'enregistrement en cours, ou son échec avec la raison.
- **FR-008** : Un arrêt brutal, à n'importe quel moment, NE DOIT PAS rendre un projet illisible.
- **FR-009** : L'accueil DOIT s'afficher au lancement et lister les projets, du plus récemment modifié au plus ancien, avec leur nom, leur date de modification, leur note et leur vignette.
- **FR-010** : Ouvrir un projet DOIT redonner la même pièce, les mêmes faces et perçages, et la même étude. La progression DOIT être affichée et l'ouverture DOIT pouvoir être annulée.
- **FR-011** : La barre d'application DOIT afficher le nom du projet ouvert, avec un menu « Projet » qui permet de revenir à l'accueil et donne les actions sur ce projet.
- **FR-012** : Le projet ouvert DOIT le rester tant que l'application tourne, même si la page est rechargée ou ouverte dans un autre onglet. Un changement fait dans un onglet DOIT apparaître dans l'autre, et un état périmé NE DOIT PAS remplacer un état plus récent.

**Projets : robustesse**

- **FR-013** : Un dossier de projet copié à un autre endroit ou depuis un autre PC, puis placé dans le dossier des projets, DOIT être listé et s'ouvrir avec le même contenu. L'accueil DOIT donner accès à ce dossier d'un clic, et montrer un projet ajouté sans qu'il faille relancer l'application.
- **FR-014** : Un projet endommagé DOIT rester listé avec une explication, et son dossier DOIT pouvoir être ouvert. Il NE DOIT PAS empêcher de lister ni d'ouvrir les autres, et l'application NE DOIT PAS le modifier.
- **FR-015** : Un projet créé avec une version antérieure DOIT s'ouvrir et être mis à jour à l'ouverture, sans question. L'ancien fichier DOIT rester dans son dossier, avec son numéro de version. Un projet qu'on n'ouvre pas NE DOIT PAS être modifié.
- **FR-016** : Un projet créé avec une version plus récente DOIT être listé avec le conseil de mettre l'application à jour. Il NE DOIT être ni ouvert ni modifié.
- **FR-017** : Dans le dossier des projets, l'application NE DOIT toucher à rien d'autre qu'à ses projets.

**Projets : ranger**

- **FR-018** : L'utilisateur DOIT pouvoir ouvrir, renommer, dupliquer et supprimer un projet, et ouvrir son dossier, depuis l'accueil et depuis le menu « Projet ».
- **FR-019** : Le nom d'un projet DOIT être obligatoire, unique sans tenir compte des majuscules, et valable comme nom de dossier Windows. Un nom refusé DOIT l'être avec sa raison précise (caractère interdit cité, nom réservé, point ou espace final, trop long, déjà pris), et NE DOIT PAS être corrigé à la place de l'utilisateur.
- **FR-020** : Le nom d'un projet DOIT être celui de son dossier : renommer l'un renomme l'autre, y compris depuis l'explorateur de Windows quand le projet est fermé.
- **FR-021** : L'utilisateur DOIT pouvoir écrire une note facultative.
- **FR-022** : Dupliquer DOIT créer une copie complète et indépendante, sous un nom unique. Le projet ouvert reste le même.
- **FR-023** : Supprimer DOIT demander une confirmation qui nomme le projet, puis envoyer son dossier dans la corbeille de Windows. Si la corbeille n'est pas disponible, rien NE DOIT être supprimé.
- **FR-024** : L'emplacement des projets DOIT être réglable dans les paramètres. Le changer NE DOIT ni déplacer ni modifier les projets existants, et l'application DOIT le dire.

**Annuler et rétablir**

- **FR-025** : Ctrl + Z et Ctrl + Y, ainsi que deux flèches dans la barre d'application, DOIVENT annuler et rétablir les modifications de l'étude, sur au moins 50 actions.
- **FR-026** : Un état obtenu en annulant ou en rétablissant DOIT être enregistré comme toute autre modification.
- **FR-027** : L'historique DOIT être propre à la séance : il se vide quand le projet est fermé.
- **FR-028** : Dans un champ de texte, Ctrl + Z et Ctrl + Y DOIVENT agir sur la saisie, pas sur l'étude.

**Matériaux**

- **FR-029** : L'icône des paramètres DOIT donner accès à « Matériaux », la bibliothèque commune à tous les projets.
- **FR-030** : Une matière DOIT avoir : un nom obligatoire et unique, un module d'élasticité (MPa), un coefficient de Poisson, une résistance à la traction dans le plan des couches (MPa), une résistance entre couches en % de la précédente, une masse volumique (g/cm³) et une note facultative.
- **FR-031** : PLA et PETG DOIVENT être fournis avec les valeurs du tableau ci-dessous, présentées comme indicatives et à remplacer par la fiche technique du filament.
- **FR-032** : L'utilisateur DOIT pouvoir modifier et dupliquer PLA et PETG, et revenir à leurs valeurs de départ.
- **FR-033** : L'utilisateur DOIT pouvoir créer, modifier, dupliquer et supprimer ses propres matières.
- **FR-034** : Une valeur hors des bornes de plausibilité DOIT déclencher un avertissement d'erreur d'unité probable, qui rappelle l'unité attendue sans empêcher d'enregistrer. Une valeur impossible DOIT être refusée.
- **FR-035** : Un projet DOIT avoir une matière, le PLA par défaut. L'utilisateur DOIT pouvoir en choisir une autre dans la bibliothèque et voir les valeurs utilisées.
- **FR-036** : Le projet DOIT garder une copie des valeurs de sa matière. Modifier ou supprimer une matière de la bibliothèque NE DOIT changer aucune étude existante.
- **FR-037** : Quand la matière d'un projet diffère de celle de la bibliothèque, le projet ouvert DOIT le signaler et proposer de reprendre les valeurs de la bibliothèque. Cette reprise DOIT être une modification de l'étude, donc annulable.

**Interface**

- **FR-038** : Les textes DOIVENT exister en français et en anglais, et les nombres et les dates suivre la langue choisie. Une saisie DOIT accepter la virgule et le point.
- **FR-039** : Une action qui ne s'applique pas DOIT être grisée avec une explication.

| Matière | Module | Poisson | Résistance | Entre couches | Masse volumique |
|---|---|---|---|---|---|
| PLA | 3000 MPa | 0,35 | 45 MPa | 55 % | 1,24 g/cm³ |
| PETG | 1900 MPa | 0,38 | 40 MPa | 60 % | 1,27 g/cm³ |

Bornes de FR-034 :

| Champ | Avertissement hors de | Refus |
|---|---|---|
| Module d'élasticité | 20 à 30 000 MPa | nul ou négatif |
| Coefficient de Poisson | 0,20 à 0,48 | négatif, ou 0,5 et plus |
| Résistance à la traction | 5 à 300 MPa | nulle ou négative |
| Résistance entre couches | 10 à 100 % | nulle, négative, ou plus de 100 % |
| Masse volumique | 0,4 à 5 g/cm³ | nulle ou négative |

### Key Entities

- **Projet** : un dossier nommé, avec une pièce, une étude, une note, une date de dernière modification, une vignette et la version de l'application qui l'a écrit. Un seul est ouvert à la fois.
- **Étude** : ce que l'utilisateur décide pour le calcul. Dans cette feature, seulement la matière. C'est sur elle que portent l'annulation et le rétablissement.
- **Matière du projet** : la copie des valeurs d'une matière, prise au moment du choix.
- **Matière de la bibliothèque** : un nom, cinq valeurs et une note. Elle est fournie (PLA, PETG) ou créée par l'utilisateur.
- **Historique** : la suite des états de l'étude pendant la séance.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** : Fermer brutalement l'application fait perdre au plus 5 secondes de travail.
- **SC-002** : Dans 100 % des essais d'arrêt brutal pendant un enregistrement, le projet se rouvre.
- **SC-003** : Copier un dossier de projet ailleurs puis l'ouvrir donne le même contenu : pièce, mesures, matière, note.
- **SC-004** : L'accueil s'affiche en moins de 2 s avec 100 projets, vignettes comprises.
- **SC-005** : Un projet dont la pièce a moins de 500 faces s'ouvre en moins de 5 s sur la machine de référence.
- **SC-006** : Avec un projet endommagé de chaque sorte (fichier vide, coupé, modifié à la main, pièce absente), tous les autres s'ouvrent et chacun des endommagés est expliqué.
- **SC-007** : Au moins 50 modifications de l'étude s'annulent puis se rétablissent, et l'étude est identique à la fin.
- **SC-008** : Un module saisi en GPa, une masse volumique en kg/m³ et une résistance entre couches en fraction (0,55) sont tous les trois signalés.
- **SC-009** : Aucune modification de la bibliothèque ne change une étude existante sans l'accord de l'utilisateur.
- **SC-010** : L'utilisateur rouvre son dernier projet en deux clics au plus après le lancement, sans avoir jamais eu à enregistrer.

## Assumptions

- Un projet commence par une pièce : il n'existe pas de projet vide, et chaque projet n'a qu'une pièce et qu'une étude. La feature 004 permettra plusieurs études.
- Cette feature écrit la première version des projets : aucun projet antérieur n'existe encore. La mise à jour est prévue et vérifiée dès maintenant, pour que la feature 004 puisse s'en servir.
- Corriger l'unité d'une pièce modifie le projet ouvert : ce n'est pas un nouvel import. Cette correction n'est pas une modification de l'étude, et ne s'annule pas avec Ctrl + Z.
- Remplacer la pièce d'un projet en gardant l'étude relève de la feature 011.
- L'étape Étude reste fermée jusqu'à la feature 004. En attendant, la matière du projet se choisit dans l'étape Modèle.
- PLA et PETG ne peuvent être ni renommés ni supprimés, pour que « revenir aux valeurs de départ » garde un sens. Leur copie peut l'être.
- Une matière créée se supprime après confirmation. Elle ne passe pas par la corbeille.
- Une matière est « la même » qu'une autre par son nom : c'est ce qui permet de signaler un écart, même pour un projet venu d'un autre PC.
- La date de dernière modification change avec le contenu du projet, pas quand on l'ouvre seulement.
- La sélection, le mode d'affichage, le plan de coupe et le point de vue ne sont pas enregistrés.
- Recharger la page vide l'historique d'annulation, mais ne perd aucune modification.
- L'emplacement des projets et la bibliothèque appartiennent à l'installation, pas au projet.
- Les features 001 et 002 fournissent l'import, le choix du solide, la correction d'unité, le suivi des traitements longs, la langue et le thème.

## Hors périmètre

- Synchronisation, partage, historique des versions d'un projet
- Import de fiches matières
- Projets rangés en sous-dossiers, recherche et étiquettes
- Ouverture d'un projet rangé hors du dossier des projets
- Plusieurs études par projet (feature 004)
- Remplacement de la pièce d'un projet (feature 011)
