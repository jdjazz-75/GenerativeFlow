# Feature Specification: Socle de l'application

**Feature Branch**: `001-socle-application`

**Created**: 2026-12-29

**Status**: Draft

**Input**: `features/001-socle-application/features.md`, avec le contexte commun `features/000-general/features.md`

## Résumé

L'utilisateur lance GenerativeFlow d'un double-clic et arrive dans une interface proche de Fusion : étapes, ruban, navigateur, vue 3D, propriétés, barre d'état. Cette feature ne calcule encore rien. Elle pose ce que toutes les suivantes réutilisent : la disposition, la navigation 3D, les langues, le thème, l'état du moteur et la gestion des traitements longs.

Dans ce document, le **moteur** désigne la partie de l'application qui répond à l'interface, et le **processus de calcul** celle qui exécute les traitements longs.

## Clarifications

### Session 2026-12-29

- Q: Que se passe-t-il quand l'utilisateur ferme l'onglet du navigateur alors que la fenêtre de commande est ouverte ? → A: L'application continue. Seule la fermeture de la fenêtre de commande arrête tout.
- Q: Que montre l'interface quand le moteur ne répond plus ? → A: Un bandeau explique quoi faire ; la vue 3D et les panneaux restent utilisables ; seules les actions qui ont besoin du moteur sont grisées ; tout se rétablit seul à son retour.
- Q: Que fait un glisser sur le cube de vue ? (retour du premier essai) → A: Il tourne la vue ; le cube suit la souris.
- Q: Quel aspect a le cube de vue ? (retour du deuxième essai) → A: Celui d'un dé à jouer au dessin fin, arêtes arrondies et coins biseautés, avec le nom des faces. La zone survolée prend une teinte claire en dégradé.
- Q: Que montre l'application à son ouverture ? (demande de l'utilisateur) → A: Un écran d'accueil illustré pendant 5 s, seulement au lancement. Un clic ou une touche le ferme avant.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Démarrer d'un double-clic (Priority: P1)

L'utilisateur double-clique sur `start.bat`. Une fenêtre de commande s'ouvre, puis son navigateur affiche l'application. Quand il ferme la fenêtre de commande, tout s'arrête.

**Why this priority**: sans démarrage fiable, rien d'autre n'est utilisable. L'utilisateur le fait à chaque session.

**Independent Test**: sur un PC où l'installation est faite, double-cliquer, constater que l'interface s'affiche, fermer la fenêtre de commande, vérifier qu'aucun processus de l'application ne reste.

**Acceptance Scenarios**:

1. **Given** l'installation est complète et l'application est arrêtée, **When** l'utilisateur double-clique sur `start.bat`, **Then** le navigateur par défaut s'ouvre sur l'interface, utilisable en moins de 10 s.
2. **Given** l'installation est absente ou incomplète, **When** il double-clique, **Then** la fenêtre de commande reste ouverte et indique ce qui manque et la commande exacte à lancer.
3. **Given** l'application tourne déjà, **When** il double-clique de nouveau, **Then** un nouvel onglet s'ouvre sur l'application en cours, sans deuxième démarrage.
4. **Given** l'adresse habituelle est occupée par un autre logiciel, **When** il double-clique, **Then** l'application démarre sur une autre adresse et le navigateur s'ouvre sur la bonne.
5. **Given** l'application tourne, avec ou sans traitement en cours, **When** il ferme la fenêtre de commande, **Then** tous les processus de l'application s'arrêtent.
6. **Given** l'application tourne, **When** un autre appareil du réseau essaie d'y accéder, **Then** la connexion est refusée.
7. **Given** l'application tourne, **When** il ferme l'onglet du navigateur puis double-clique de nouveau sur `start.bat`, **Then** il retrouve l'application dans l'état où elle était, traitement en cours compris.
8. **Given** l'application est arrêtée, **When** il double-clique sur `start.bat`, **Then** un écran d'accueil illustré reste affiché 5 s, puis laisse place à l'interface ; un clic ou une touche le ferme aussitôt.

---

### User Story 2 - Se repérer dans l'interface et naviguer en 3D (Priority: P1)

L'utilisateur retrouve la disposition de Fusion et manipule la vue 3D avec les mêmes gestes, sans rien réapprendre.

**Why this priority**: c'est le cadre visible de toutes les features suivantes. Une navigation différente de Fusion gênerait à chaque utilisation.

**Independent Test**: ouvrir l'interface, vérifier la présence de chaque zone, puis tourner, déplacer, zoomer, cadrer et cliquer sur le cube de vue.

**Acceptance Scenarios**:

1. **Given** l'interface est ouverte, **When** l'utilisateur la regarde, **Then** il voit la barre d'application, les étapes, le ruban, le navigateur, la vue 3D, les propriétés et la barre d'état.
2. **Given** l'interface est ouverte, **When** il regarde les étapes, **Then** Modèle est active ; Étude, Calcul, Résultat et Export sont visibles et grisées, avec une infobulle qui dit ce qui manque.
3. **Given** la vue 3D, **When** il l'observe, **Then** il voit une grille au sol graduée en mm, le repère X/Y/Z avec Z vers le haut, et le cube de vue en haut à droite.
4. **Given** la vue 3D, **When** il utilise la molette, le bouton du milieu, ou Maj + bouton du milieu, **Then** la vue zoome vers le curseur, se déplace, ou tourne.
5. **Given** une vue quelconque, **When** il double-clique du bouton du milieu ou appuie sur F6, **Then** tout le contenu est cadré.
6. **Given** le cube de vue, **When** il clique sur une face, une arête ou un coin, **Then** la caméra prend l'orientation correspondante.
7. **Given** le cube de vue, **When** il le fait glisser avec le bouton gauche, **Then** le cube et la vue tournent avec la souris, même si elle sort du cube, et le relâchement ne choisit aucune face.

---

### User Story 3 - Suivre et annuler un traitement long (Priority: P2)

L'utilisateur lance un traitement de démonstration, suit sa progression, peut l'annuler, et voit le résultat ou l'erreur. Les vrais calculs utiliseront le même mécanisme.

**Why this priority**: toutes les features de calcul en dépendent, et ses défauts coûteraient cher à corriger plus tard.

**Independent Test**: lancer la démonstration de 10 s et la laisser finir ; la relancer et l'annuler ; la relancer et arrêter de force le processus de calcul.

**Acceptance Scenarios**:

1. **Given** aucun traitement en cours, **When** l'utilisateur lance la démonstration, **Then** une progression en pourcentage avance pendant 10 s, puis la fin est annoncée.
2. **Given** la démonstration est en cours, **When** il l'annule, **Then** elle s'arrête en moins de 2 s et l'état « annulé » est affiché, sans message d'erreur.
3. **Given** la démonstration est en cours, **When** il manipule la vue 3D et l'interface, **Then** elles restent fluides.
4. **Given** la démonstration est en cours, **When** le processus de calcul est tué, **Then** un message clair annonce l'arrêt inattendu, l'application continue, et la démonstration peut être relancée.
5. **Given** la démonstration est en cours, **When** il recharge la page ou ouvre un second onglet, **Then** la progression en cours est affichée.

---

### User Story 4 - Savoir si le moteur fonctionne (Priority: P2)

L'utilisateur voit en permanence si le moteur répond. En cas de problème, il est prévenu et trouve facilement les informations utiles.

**Why this priority**: une interface figée sans explication est la pire panne pour une personne seule face à son outil.

**Independent Test**: arrêter le moteur pendant que l'interface est ouverte, constater le bandeau, redémarrer, constater la reconnexion ; ouvrir « À propos » et le dossier du journal.

**Acceptance Scenarios**:

1. **Given** le moteur répond, **When** l'utilisateur regarde la barre d'état, **Then** elle indique que le moteur est prêt.
2. **Given** l'interface est ouverte, **When** le moteur s'arrête, **Then** un bandeau l'indique en moins de 5 s et dit comment redémarrer.
3. **Given** le bandeau est affiché, **When** l'utilisateur manipule la vue 3D, les panneaux, la langue ou le thème, **Then** tout fonctionne ; les actions qui ont besoin du moteur sont grisées avec une explication.
4. **Given** le bandeau est affiché, **When** le moteur revient, **Then** l'interface se reconnecte seule en moins de 5 s et le bandeau disparaît, sans recharger la page.
5. **Given** l'interface est ouverte, **When** il ouvre « À propos », **Then** il voit la version, le processeur, la mémoire et le nombre de cœurs utilisés.
6. **Given** la page « À propos », **When** il clique sur le bouton du journal, **Then** le dossier du journal s'ouvre dans l'Explorateur Windows.

---

### User Story 5 - Choisir sa langue et son thème (Priority: P3)

L'utilisateur passe du français à l'anglais et choisit un thème clair, sombre, ou celui de Windows. Ses choix sont conservés.

**Why this priority**: c'est un confort attendu, mais l'application est utilisable sans. Les textes sont néanmoins prêts pour les deux langues dès la première story.

**Independent Test**: basculer la langue et le thème, parcourir chaque zone de l'interface, fermer, relancer.

**Acceptance Scenarios**:

1. **Given** l'interface en français, **When** l'utilisateur clique sur FR/EN, **Then** tous les textes passent en anglais immédiatement, sans recharger la page.
2. **Given** le choix « thème de Windows », **When** Windows passe en sombre, **Then** l'interface suit sans action.
3. **Given** la langue anglaise et le thème sombre choisis, **When** il ferme et relance l'application, même sur une autre adresse, **Then** ces choix sont conservés.
4. **Given** un premier lancement, **When** l'interface s'affiche, **Then** elle est en français et en thème clair.

---

### User Story 6 - Adapter la place des panneaux (Priority: P3)

L'utilisateur redimensionne ou replie les panneaux gauche et droit pour agrandir la vue 3D, et retrouve sa disposition au lancement suivant.

**Why this priority**: utile sur un écran de portable, sans bloquer l'usage.

**Independent Test**: redimensionner les deux panneaux, en replier un, relancer l'application.

**Acceptance Scenarios**:

1. **Given** un panneau ouvert, **When** l'utilisateur fait glisser son bord, **Then** sa largeur change entre un minimum et un maximum, et la vue 3D occupe la place restante.
2. **Given** un panneau ouvert, **When** il le replie, **Then** il reste un bouton visible pour le rouvrir à la même largeur.
3. **Given** une disposition modifiée, **When** il relance l'application, **Then** il retrouve les largeurs et les panneaux repliés.

### Edge Cases

- Double-clic répété et rapide sur `start.bat` : une seule application démarre.
- L'adresse habituelle est occupée par un logiciel qui répond lui aussi : il ne doit pas être pris pour GenerativeFlow.
- Un traitement était en cours quand le moteur s'est arrêté : à son retour, l'interface indique que ce traitement est perdu, au lieu de l'afficher comme en cours.
- Aucune adresse de repli n'est libre : la fenêtre de commande explique le problème et reste ouverte.
- L'application s'est arrêtée brutalement la fois précédente : le démarrage suivant fonctionne normalement.
- Le dossier de l'application est dans un chemin avec des espaces ou des accents : tout fonctionne.
- L'utilisateur lance un traitement alors qu'un autre tourne : le second est refusé avec une explication.
- L'utilisateur annule au moment où le traitement se termine : un seul état final est affiché, sans erreur.
- Le traitement ne réagit pas à la demande d'annulation : il est arrêté de force.
- Les préférences enregistrées sont illisibles : l'application démarre avec les valeurs par défaut.
- La fenêtre fait moins de 1280 px de large : l'interface reste utilisable en faisant défiler, sans zones superposées.
- La vue 3D ne peut pas s'afficher sur ce navigateur : un message l'explique dans la zone de vue, et le reste fonctionne.
- La carte graphique redémarre pendant l'utilisation : un message l'explique dans la zone de vue, et la vue revient d'elle-même.
- Le dossier de données de l'application ne peut pas être utilisé : la fenêtre de commande dit lequel et quoi vérifier, et reste ouverte.

## Requirements *(mandatory)*

### Functional Requirements

**Démarrage et arrêt**

- **FR-001** : Un double-clic sur `start.bat` DOIT démarrer l'application et ouvrir le navigateur par défaut sur son interface.
- **FR-002** : Si l'installation est incomplète, le démarrage DOIT s'interrompre en indiquant ce qui manque et la commande exacte à lancer.
- **FR-003** : Si l'application tourne déjà, le démarrage DOIT seulement ouvrir un nouvel onglet sur celle-ci.
- **FR-004** : Si l'adresse habituelle est occupée par un autre logiciel, l'application DOIT essayer les adresses suivantes, ouvrir la bonne et l'indiquer dans la fenêtre de commande.
- **FR-005** : Fermer la fenêtre de commande DOIT arrêter tous les processus de l'application, même pendant un traitement. C'est le seul moyen prévu : fermer l'onglet du navigateur NE DOIT PAS arrêter l'application ni le traitement en cours.
- **FR-006** : L'application NE DOIT être accessible que depuis ce PC, y compris face à une page web malveillante ouverte dans le même navigateur.
- **FR-007** : L'application DOIT démarrer et fonctionner sans connexion internet, et n'envoyer aucune donnée à l'extérieur.
- **FR-031** : Au lancement, un écran d'accueil illustré DOIT rester affiché 5 s pendant que l'interface se prépare. Un clic ou une touche DOIT le fermer aussitôt. Il NE DOIT PAS apparaître quand la page est rechargée, ni sur un onglet ouvert alors que l'application tourne déjà.

**Interface et navigation**

- **FR-008** : L'interface DOIT présenter la barre d'application, les étapes, le ruban, le navigateur, la vue 3D, les propriétés et la barre d'état, selon la disposition du contexte commun.
- **FR-009** : Les étapes Modèle, Étude, Calcul, Résultat et Export DOIVENT être visibles. Seule Modèle est active ; les autres sont grisées avec une infobulle qui dit ce qui manque.
- **FR-010** : La vue 3D DOIT afficher une grille au sol graduée en mm, le repère X/Y/Z (Z vers le haut) et le cube de vue.
- **FR-011** : La navigation DOIT suivre Fusion : molette pour zoomer vers le curseur, bouton du milieu pour déplacer, Maj + bouton du milieu pour tourner, double-clic du milieu ou F6 pour cadrer tout.
- **FR-012** : Le cube de vue DOIT orienter la caméra selon la face, l'arête ou le coin cliqué, et tourner la vue en suivant la souris quand l'utilisateur le fait glisser.
- **FR-013** : L'interface DOIT être complète et sans défilement à partir de 1280 px de large.
- **FR-014** : Les actions de la vue 3D DOIVENT aussi être proposées par une barre de navigation visible.

**Traitements longs**

- **FR-015** : L'application DOIT offrir un mécanisme commun pour démarrer un traitement long, suivre sa progression, l'annuler et obtenir son résultat ou son erreur.
- **FR-016** : L'utilisateur DOIT pouvoir lancer un traitement de démonstration, un compte à rebours de 10 s, depuis la page « À propos ». Sa progression et son annulation DOIVENT être accessibles dans la barre d'état, visible de partout.
- **FR-017** : L'annulation DOIT rester possible à tout moment du traitement, et aboutir même si celui-ci ne coopère pas.
- **FR-018** : L'interface et la vue 3D DOIVENT rester fluides pendant un traitement.
- **FR-019** : L'arrêt inattendu du processus de calcul DOIT produire une erreur compréhensible, sans arrêter l'application, et un nouveau traitement DOIT pouvoir être lancé ensuite.
- **FR-020** : Un seul traitement s'exécute à la fois. Une nouvelle demande pendant ce temps DOIT être refusée avec une explication.
- **FR-021** : Recharger la page ou ouvrir un autre onglet DOIT permettre de retrouver le traitement en cours et sa progression.

**État du moteur**

- **FR-022** : La barre d'état DOIT indiquer en permanence si le moteur répond.
- **FR-023** : Si le moteur ne répond plus, un bandeau DOIT l'indiquer et dire comment le relancer. La vue 3D et les panneaux DOIVENT rester utilisables ; seules les actions qui ont besoin du moteur sont grisées, avec une explication. L'interface DOIT se reconnecter seule à son retour.
- **FR-024** : Une page « À propos » DOIT afficher la version, le processeur, la mémoire et le nombre de cœurs utilisés.
- **FR-025** : L'application DOIT écrire un journal sur le disque, de taille limitée, et un bouton DOIT ouvrir son dossier.

**Langue, thème et panneaux**

- **FR-026** : Un bouton FR/EN dans la barre d'application DOIT changer la langue de tous les textes, sans rechargement. Le français est la langue par défaut.
- **FR-027** : L'utilisateur DOIT pouvoir choisir un thème clair (par défaut), sombre, ou celui de Windows.
- **FR-028** : Les panneaux gauche et droit DOIVENT pouvoir être redimensionnés, repliés et rouverts.
- **FR-029** : La langue, le thème, les largeurs et l'état des panneaux DOIVENT être conservés entre deux lancements, même si l'adresse de l'application a changé.
- **FR-030** : Tout message d'erreur DOIT dire ce qui bloque et comment le corriger, dans la langue choisie, sans identifiant technique.

### Key Entities

- **Traitement** : une tâche longue. Il a un type, un état (en attente, en cours, annulation demandée, terminé, annulé, en erreur), une progression de 0 à 100 %, une étape courante, puis un résultat ou une erreur.
- **Préférences** : la langue, le thème, la largeur et l'état replié de chaque panneau. Elles appartiennent à l'installation, pas à un projet.
- **Informations système** : la version de l'application, le processeur, la mémoire, le nombre de cœurs présents et utilisés, l'emplacement du journal.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** : Du double-clic sur `start.bat` à l'interface utilisable, il s'écoule moins de 10 s sur la machine de référence (hors premier lancement après installation), écran d'accueil compris.
- **SC-002** : Après un changement de langue, aucun texte ne reste dans l'autre langue, dans aucune zone de l'interface.
- **SC-003** : L'annulation du traitement de démonstration l'arrête en moins de 2 s, dans 100 % des essais.
- **SC-004** : Quand le processus de calcul est tué pendant la démonstration, une erreur claire s'affiche en moins de 3 s et un nouveau traitement peut aboutir sans relancer l'application.
- **SC-005** : Après fermeture de la fenêtre de commande, aucun processus de l'application ne reste au bout de 5 s.
- **SC-006** : Une perte ou un retour du moteur est visible dans l'interface en moins de 5 s.
- **SC-007** : Pendant la démonstration, la vue 3D reste fluide (au moins 30 images par seconde quand on la manipule).
- **SC-008** : Une personne habituée à Fusion tourne, déplace, zoome et cadre la vue du premier coup, sans aide.

## Assumptions

- Python et Node sont installés par l'utilisateur, en suivant le README. Une commande unique installe ensuite tout le reste ; elle est à relancer après une mise à jour. Un installateur Windows est hors périmètre.
- Un seul utilisateur, sur Windows 11, avec un navigateur récent (Edge, Chrome ou Firefox).
- La démonstration est un outil de vérification : elle reste dans la page « À propos », sous le nom « Tester le moteur ».
- La vue 3D est vide dans cette feature : « cadrer tout » cadre la grille de départ sans changer l'orientation, comme dans Fusion.
- Le navigateur et le panneau de propriétés affichent un texte d'accueil tant qu'aucun modèle n'est importé.
- Annuler et rétablir, le menu Projet et les outils du ruban de l'étape Modèle arrivent avec les features suivantes. Leur emplacement est réservé, sans bouton inactif sans explication.

## Hors périmètre

- Import de fichiers, projets, calcul réel
- Installateur Windows
