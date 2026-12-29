# Constitution de GenerativeFlow

GenerativeFlow est une application locale de generative design pour l'impression 3D FDM
(PLA, PETG), destinée à un usage personnel aux côtés d'Autodesk Fusion.

DOIT et NE DOIT PAS expriment une obligation vérifiable. DEVRAIT exprime une recommandation
dont on peut s'écarter en le justifiant dans le `plan.md`.

## Principes fondamentaux

### I. Simplicité d'abord

L'application sert un seul utilisateur, sur un seul PC, hors ligne.

- L'application DOIT fonctionner sans connexion internet et n'envoyer aucune donnée à l'extérieur.
- Le serveur DOIT écouter uniquement sur `127.0.0.1`.
- Il NE DOIT PAS y avoir de compte utilisateur, de base de données, de file de messages ni de
  service cloud. Un projet est un dossier lisible et copiable.
- Un parcours standard DOIT tenir en cinq étapes : Modèle, Étude, Calcul, Résultat, Export.
- Toute dépendance ajoutée DOIT être justifiée dans le `plan.md` par un besoin de la feature en cours.

**Pourquoi** : c'est un outil personnel. Chaque couche d'infrastructure coûte plus qu'elle ne rapporte.

### II. Calcul juste et honnête (NON NÉGOCIABLE)

Un résultat faux mais joli est pire qu'une erreur affichée.

- Les unités internes DOIVENT être mm, N, MPa et tonne/mm³ (masse affichée en g). Toute conversion
  (kg vers N, par exemple) DOIT se faire à la frontière de l'API, jamais dans le moteur.
- Tout changement dans `engine/fem` ou `engine/topopt` DOIT passer les tests de référence de
  `backend/tests/validation` : flèche d'une poutre à moins de 5 % de la théorie, équilibre des
  réactions à moins de 0,1 %, volume visé atteint à moins de 1 % près.
- Un calcul qui ne converge pas DOIT être signalé comme tel. Il NE DOIT PAS être présenté comme réussi.
- Le coefficient de sécurité DOIT toujours être affiché avec ses hypothèses (pièce pleine, matière
  indicative, réduction entre couches) et la mention « indicatif ».
- Les durées affichées avant un calcul DOIVENT provenir d'une mesure faite sur la machine.

**Pourquoi** : la pièce imprimée portera une vraie charge. L'utilisateur doit savoir ce que vaut le chiffre.

### III. Surfaces fonctionnelles exactes

- Les faces conservées (perçages, appuis, portées) DOIVENT ressortir à la cote du STEP d'origine, à
  la tolérance de tessellation près (0,05 mm par défaut). Elles NE DOIVENT PAS être lissées.
- La matière NE DOIT JAMAIS dépasser du volume de départ ni entrer dans une zone interdite.
- Tout maillage exporté DOIT être étanche, orienté vers l'extérieur et d'un seul tenant. Sinon
  l'export est bloqué avec une explication.

**Pourquoi** : une pièce organique n'est utile que si les vis passent et si elle s'assemble.

### IV. Moteur indépendant de l'interface

- `backend/engine/` DOIT être un paquet Python pur : aucun import de FastAPI, de Pydantic ou de `app/`.
- Tout traitement pouvant dépasser 1 seconde DOIT s'exécuter dans un processus séparé, avec
  progression et annulation.
- L'API DOIT répondre en moins de 200 ms (hors transfert de maillage) pendant un calcul.
- Un plantage du processus de calcul NE DOIT PAS arrêter l'application ni perdre l'étude.

**Pourquoi** : le moteur se teste et s'optimise seul, et l'interface reste fluide quoi qu'il arrive.

### V. Contrat d'API unique et typé

- Les schémas Pydantic de `backend/app/schemas/` sont la seule source de vérité des échanges.
- Les types TypeScript DOIVENT être générés depuis OpenAPI, jamais écrits à la main.
- Les erreurs DOIVENT renvoyer un `code` stable et des paramètres. Le texte affiché vient des
  traductions du frontend.
- Python : annotations complètes, `mypy --strict` sur `engine/` et `app/`. TypeScript : `strict: true`,
  sans `any` ni `@ts-ignore`.

**Pourquoi** : une dérive entre les deux côtés doit se voir à la compilation, pas à l'usage.

### VI. Ergonomie familière et bilingue

- La navigation 3D DOIT suivre les réglages par défaut de Fusion : molette pour zoomer, bouton
  du milieu pour déplacer, Maj + bouton du milieu pour tourner.
- Les couleurs de zones DOIVENT être constantes partout : vert = conservé, rouge = interdit.
- Aucun texte visible NE DOIT être écrit en dur : tout passe par les fichiers `fr` et `en`, et les
  deux DOIVENT avoir les mêmes clés (vérifié par un test).
- Toute action longue DOIT montrer sa progression, et toute action destructrice DOIT être annulable
  ou confirmée.
- Un message d'erreur DOIT dire ce qui bloque et comment le corriger.

**Pourquoi** : l'utilisateur passe de Fusion à GenerativeFlow dans la même minute.

### VII. Tests utiles

- Chaque user story DOIT avoir au moins un test automatisé écrit dans la même feature.
- Les tests NE DOIVENT PAS dépendre d'un fichier extérieur au dépôt : les pièces STEP de test sont
  générées par script ou stockées dans `backend/tests/fixtures`.
- La suite rapide (hors marqueur `slow`) DOIT durer moins de 60 secondes.
- Couverture visée : 85 % sur `engine/`, 75 % sur `app/`. Côté frontend, on teste la logique, pas le rendu WebGL.

**Pourquoi** : le moteur numérique est la partie où une régression passe le plus facilement inaperçue.

## Pile technique figée

Ces choix ont été vérifiés ensemble sur Windows 11 et Python 3.13 (voir `docs/etude-technique.md`).
Changer une ligne demande un amendement.

| Couche | Technologie |
|---|---|
| Langage backend | Python 3.13, environnement `backend/.venv` |
| API | FastAPI, Uvicorn, Pydantic 2 ; progression par SSE |
| CAO (STEP) | build123d 0.15 (noyau OpenCASCADE) |
| Calcul | NumPy, SciPy, Numba ; solveur multigrille interne, sans matrice assemblée |
| Maillage | scikit-image (marching cubes), trimesh, manifold3d, fast-simplification |
| Export | lib3mf (3MF), trimesh (STL), build123d (STEP facetté) |
| Interface | React 19, Vite 8, TypeScript **5.9**, Tailwind CSS 4 |
| 3D | three.js, @react-three/fiber, @react-three/drei, three-mesh-bvh |
| État et données | TanStack Query (serveur), Zustand (interface locale) |
| Langues | i18next, react-i18next |
| Qualité | pytest, ruff, mypy ; Vitest, ESLint, Playwright |

Contraintes connues :

- TypeScript reste en 5.9 : `openapi-typescript` 7 exige la version 5, `typescript-eslint` refuse la 7.
- FEniCSx et scikit-sparse sont exclus : pas de paquet Windows pour Python 3.13.
- gmsh est exclu : licence GPL, et inutile avec une grille de voxels.
- CUDA est exclu : la machine cible a un GPU AMD.

## Contraintes de performance

Machine de référence : Ryzen AI 7 350 (8 cœurs), 32 Go de RAM, sans GPU dédié.

- Affichage 3D : au moins 30 images/s avec 500 000 triangles.
- Import d'un STEP courant (moins de 500 faces) : moins de 5 s.
- Mémoire du calcul : moins de 4 Go pour 1 million de voxels.
- Le calcul DOIT laisser au moins 2 fils d'exécution libres, pour que le PC reste utilisable.

## Méthode de travail

1. Une feature = un dossier `features/NNN-nom/` (le besoin, écrit par l'humain), un dossier
   `specs/NNN-nom/` (généré par Spec Kit) et une branche Git `NNN-nom`.
2. Les features se réalisent dans l'ordre des numéros. Une feature commence quand la précédente est
   fusionnée dans `main`.
3. Cycle : `specify` → `clarify` → `plan` → `tasks` → `analyze` → `implement` → `converge`.
   On reboucle `implement` puis `converge` jusqu'à ce que `converge` n'ajoute plus de tâche.
4. `spec.md` décrit le quoi et le pourquoi, sans technologie. Les choix techniques vont dans `plan.md`.
5. Une feature est terminée quand `converge` est propre, que les tests passent et que le scénario de
   validation de son `speckit.md` a été rejoué à la main.
6. Les prototypes de `prototypes/` servent de référence. Le code de production NE DOIT PAS les importer.

## Gouvernance

- Cette constitution prime sur `CLAUDE.md`, les `features.md` et les plans.
- Chaque `plan.md` DOIT contenir un contrôle de conformité, principe par principe. Un écart DOIT être
  justifié dans sa section « Complexity Tracking ».
- Un amendement passe par `/speckit-constitution`, avec une version sémantique : majeure pour un
  principe retiré ou inversé, mineure pour un ajout, correctif pour une clarification.

**Version** : 1.0.0 | **Ratifiée le** : 2026-12-29 | **Dernière modification** : 2026-12-29
