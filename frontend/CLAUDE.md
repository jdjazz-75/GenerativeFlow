# Frontend

À lire en plus du `CLAUDE.md` racine. React 19, Vite 8, TypeScript 5.9 strict, Tailwind 4.

## Conventions

- Appels à l'API : uniquement par `src/lib/api`, avec TanStack Query. Types générés, jamais recopiés.
- Zustand : état d'interface et étude en cours de modification. Ne pas y dupliquer les données du serveur.
- Un domaine = un dossier dans `src/features/`. Un domaine n'importe pas un autre domaine : ce qui est commun va dans `components/`, `viewer/` ou `lib/`.
- Textes : `t("domaine.cle")`. Nombres : fonctions de `src/lib/format`, qui gèrent virgule, unité et langue.
- Couleurs : jetons de thème Tailwind (`preserved`, `obstacle`, `support`, `load`, `accent`). Pas de valeur hexadécimale dans un composant.
- Icônes Lucide, toujours avec un libellé ou une infobulle.
- Images : version légère (WebP) dans `public/`, original dans `docs/images/`. Tout ce qui est dans `public/` est copié tel quel dans l'application.
- Écran d'accueil : seulement si l'adresse finit par `#start`, ajouté par le lanceur. Ouvrir l'adresse simple dans les tests et en développement.
- Action qui a besoin du moteur : `useEngineBlock` de `src/lib/engine` la grise et explique pourquoi. La vue 3D et les panneaux restent utilisables sans moteur.
- Réglage à conserver : champ de `Preferences` côté serveur, puis `src/lib/preferences`. Pas de `localStorage` : il est lié au port, qui peut changer.
- Panneau latéral : `components/SidePanel`, qui gère largeur, repli et fermeture.

## Vue 3D

- Repère de la pièce : Z vers le haut, en mm, comme dans Fusion et les slicers. Régler l'axe vertical de la caméra une fois pour toutes, ne jamais pivoter la pièce.
- Navigation : molette pour zoomer vers le curseur, milieu pour déplacer, Maj + milieu pour tourner. Cube de vue : clic pour s'orienter, glisser pour tourner.
- Une seule géométrie fusionnée par pièce, avec une table de correspondance triangle vers face. Pas un objet par face.
- Rendu à la demande (`frameloop="demand"`), pour laisser le processeur au calcul.
- `Canvas` : garder `resize={{ debounce: 0 }}`, sinon la vue traîne derrière le bord d'un panneau.
- Couleurs en WebGL : `useThemeColors`, qui lit les jetons `--app-*` et suit le thème.
- Textes en 3D : `textTexture` ou `Label`. Le `Text` de drei télécharge une police, or l'application est hors ligne.
- Cube de vue : forme et zones dans `cubeShape.ts`, aspect dans `CubeMaterial.tsx`. Les deux partagent la même formule.
- Libérer géométries et matériaux quand un modèle est remplacé.
- Maillages et grands tableaux : hors de l'état React.

## Tests

- Vitest pour la logique : formats, stores, règles d'affichage, égalité des clés `fr` et `en`.
- Playwright pour les parcours principaux, dans Edge et sur la version construite : lancer `npm run build` avant. Pas de test au pixel près sur la vue 3D.
- Arrêter ou relancer l'application dans un parcours : `app.stop()`, `app.restart()`, `app.restartElsewhere()` de `e2e/fixtures.ts`. Ils empêchent les autres parcours de prendre l'adresse libérée.
