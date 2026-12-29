# Feature 001 — Socle de l'application

Contexte commun : `features/000-general/features.md`

## Objet

- Lancer GenerativeFlow d'un double-clic et arriver dans une interface prête à recevoir les features suivantes
- Poser une fois pour toutes la disposition, les langues, le thème et le lien entre l'interface et le moteur

## Démarrage

Règles :
- Un double-clic sur `start.bat` démarre l'application et ouvre le navigateur par défaut
- Premier lancement : si l'installation est incomplète, un message dit quelle commande lancer
- Si l'application tourne déjà, `start.bat` ouvre seulement un nouvel onglet
- Si le port est occupé par un autre logiciel, l'application en prend un autre et ouvre la bonne adresse
- Fermer la fenêtre de commande arrête tout, sans processus restant
- L'application n'est accessible que depuis ce PC

## Interface

Règles :
- Disposition complète du contexte commun : barre d'application, étapes, ruban, navigateur, vue 3D, propriétés, barre d'état
- Les étapes Modèle, Étude, Calcul, Résultat et Export sont visibles ; seule Modèle est active
- La vue 3D affiche une grille au sol graduée en mm, le repère X/Y/Z et le cube de vue
- La navigation 3D fonctionne comme dans Fusion (voir contexte commun)
- Les panneaux gauche et droit se redimensionnent et se replient ; leur état est mémorisé
- Largeur minimale prise en charge : 1280 px

## Langues et thème

Règles :
- Bouton FR/EN dans la barre d'application, effet immédiat sans rechargement
- Thème clair, sombre, ou celui de Windows
- Langue et thème sont mémorisés entre deux lancements

## État du moteur

Règles :
- La barre d'état indique si le moteur répond
- Si le moteur s'arrête, un bandeau l'indique, et l'interface se reconnecte seule quand il revient
- Une page « À propos » donne la version, le processeur, la mémoire et le nombre de cœurs utilisés
- Un journal est écrit sur le disque ; un bouton ouvre son dossier

## Traitements longs

Règles :
- Un mécanisme commun gère les traitements longs : démarrer, suivre la progression, annuler, récupérer le résultat ou l'erreur
- Un traitement de démonstration (compte à rebours de 10 s) permet de le vérifier dans l'interface
- L'interface reste fluide pendant le traitement

## Critères d'acceptation

- De `start.bat` à l'interface utilisable : moins de 10 s
- Changer de langue ne laisse aucun texte dans l'autre langue
- Annuler le traitement de démonstration l'arrête en moins de 2 s
- Tuer le processus de calcul pendant la démonstration affiche une erreur claire, et l'application continue

## Hors périmètre

- Import de fichiers, projets, calcul réel
- Installateur Windows
