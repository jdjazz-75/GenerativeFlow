# Modèle de données : Définition de l'étude

Schémas Pydantic de `backend/app/schemas/`. Ce document est la référence des bornes ; les tâches y renvoient.

## Contenu du projet (`project.py`)

`ProjectContent` perd `study` et gagne :

| Champ | Type | Règle |
|---|---|---|
| `ProjectContent.studies` | liste de `Study` | Au moins une |
| `ProjectContent.active_study_id` | texte | Une étude de la liste. Sinon (fichier modifié à la main), l'interface montre la première |

`ProjectFile.schema_version` vaut 2. Mise à jour depuis la version 1 : `study.material` devient la matière d'une étude aux valeurs de départ.

## Étude (`study.py`)

### Study

| Champ | Type | Règle |
|---|---|---|
| `Study.id` | identifiant | 1 à 64 caractères |
| `Study.number` | entier | À partir de 1. Donne le nom affiché quand `name` est vide |
| `Study.name` | texte ou vide | 1 à 60 caractères, espaces des bords retirés |
| `Study.material` | `Material` | Copie, comme dans la feature 003 |
| `Study.target_mass_percent` | nombre | De 5 à 90, 30 par défaut |
| `Study.supports` | liste de `Support` | |
| `Study.load_cases` | liste de `LoadCase` | Au moins un |
| `Study.preserved` | liste de `PreservedRegion` | |
| `Study.obstacles` | liste de `CylinderObstacle` ou `BoxObstacle` | Distingués par `shape` |

Le nom affiché d'une étude est unique dans le projet, sans tenir compte des majuscules. L'interface refuse un doublon.

### Champs communs aux fixations, efforts et zones

| Champ | Type | Règle |
|---|---|---|
| `id` | identifiant | 1 à 64 caractères |
| `number` | entier | À partir de 1. Unique par sorte d'élément dans l'étude, jamais redonné tant que l'élément existe |

### Support

| Champ | Type | Règle |
|---|---|---|
| `Support.faces` | liste de numéros de faces | Au moins une. Une face n'est que dans une fixation : l'outil le refuse, un fichier modifié à la main est accepté tel quel |
| `Support.kind` | `fixed` ou `sliding` | `fixed` par défaut |
| `Support.preserved_thickness_mm` | nombre | Plus de 0, 1000 au plus, 3 par défaut |

### LoadCase

| Champ | Type | Règle |
|---|---|---|
| `LoadCase.id`, `LoadCase.number` | | Comme ci-dessus |
| `LoadCase.name` | texte ou vide | Comme `Study.name`, unique dans l'étude |
| `LoadCase.weight` | nombre | De 0,1 à 10, 1 par défaut : l'importance |
| `LoadCase.loads` | liste de `Load` | |

### Load

| Champ | Type | Règle |
|---|---|---|
| `Load.faces` | liste de numéros de faces | Au moins une |
| `Load.force_n` | nombre | Plus de 0, 1 000 000 au plus. Force totale, en N |
| `Load.direction` | `LoadDirection` | |
| `Load.preserved_thickness_mm` | nombre | Comme `Support.preserved_thickness_mm` |

### LoadDirection

| Champ | Type | Règle |
|---|---|---|
| `LoadDirection.kind` | `face`, `x`, `y`, `z` ou `vector` | `face` par défaut |
| `LoadDirection.vector` | trois nombres ou vide | Demandé, et non nul, si `kind` vaut `vector` ; vide sinon |
| `LoadDirection.is_reversed` | oui ou non | Non par défaut |

Vecteur obtenu, avant « Inverser » :

| `kind` | Vecteur |
|---|---|
| `face`, sur des plans de même orientation | Vers la matière |
| `face`, sur des perçages parallèles | Leur axe |
| `face`, autres cas | Aucun : contrôle `load_without_direction` |
| `x`, `y`, `z` | L'axe du repère, sens positif |
| `vector` | Le vecteur, ramené à une longueur de 1 |

Même orientation : à 1° près.

### PreservedRegion

| Champ | Type | Règle |
|---|---|---|
| `PreservedRegion.faces` | liste de numéros de faces | Au moins une |
| `PreservedRegion.thickness_mm` | nombre | Plus de 0, 1000 au plus, 3 par défaut |

Les faces des fixations et des efforts sont conservées d'office. Ce ne sont pas des `PreservedRegion` : elles se déduisent de `Support` et `Load`. Sur une face gardée plusieurs fois, l'épaisseur la plus grande l'emporte.

« Conserver tous les perçages » crée une seule `PreservedRegion`, avec les perçages qui ne sont dans aucune autre. Un perçage conservé d'office en fait partie : il le reste ainsi si sa fixation est supprimée.

### CylinderObstacle (`shape: "cylinder"`)

| Champ | Type | Règle |
|---|---|---|
| `CylinderObstacle.hole_faces` | liste de numéros de faces | Celles d'un perçage |
| `CylinderObstacle.is_other_side` | oui ou non | Faux : du côté vers lequel pointe l'axe |
| `CylinderObstacle.offset_mm` | nombre | Distance du bord du perçage au début du cylindre, positive vers l'extérieur. 0 par défaut |
| `CylinderObstacle.diameter_mm` | nombre | Plus de 0 |
| `CylinderObstacle.length_mm` | nombre | Plus de 0 |

### BoxObstacle (`shape: "box"`)

| Champ | Type | Règle |
|---|---|---|
| `BoxObstacle.center_mm` | trois nombres | Repère du fichier STEP |
| `BoxObstacle.size_mm` | trois nombres | Plus de 0 |

Longueurs et positions d'une zone interdite restent entre −1e8 et 1e8 mm. Cette borne ne sert qu'à écarter un nombre absurde : une pièce peut être loin de l'origine, et corriger son unité peut tout multiplier par 1 000. Une valeur qui la dépasserait alors est ramenée à la borne, sinon le projet ne se relirait plus.

## Contrôle

### StudyReport

| Champ | Type | Sens |
|---|---|---|
| `checks` | liste de `Check` | Vide si tout est prêt, sans avertissement |
| `preserved_volume_mm3` | nombre | Matière conservée, sans compter deux fois ce qui se recouvre |
| `available_volume_mm3` | nombre | Pièce sans les zones interdites |

### Check

| Champ | Type | Sens |
|---|---|---|
| `code` | `CheckCode` | |
| `is_blocking` | oui ou non | |
| `elements` | liste d'identifiants | En cause, le premier est celui à corriger |
| `params` | valeurs | Selon le code |
| `movements` | liste de `Movement` | Pour `part_free` seulement |

`Movement.kind` vaut `slide` (glisser) ou `turn` (tourner). `Movement.axis` est une direction de longueur 1.

### CheckCode (liste fermée)

| Code | Bloque | Quand | Éléments | Paramètres |
|---|---|---|---|---|
| `no_support` | oui | Aucune fixation | | |
| `load_case_empty` | oui | Un cas sans effort | cas | |
| `part_free` | oui | Des fixations, mais un mouvement reste possible | fixations | |
| `obstacle_on_preserved` | oui | Recouvrement réel | zone interdite, puis fixation, effort ou zone conservée | |
| `preserved_too_heavy` | oui | Volume conservé supérieur au volume visé | | `preserved_mm3`, `target_mm3` |
| `obstacles_too_large` | oui | Volume restant inférieur au volume visé | zones interdites | `available_mm3`, `target_mm3` |
| `face_missing` | oui | Une face que la pièce n'a pas | élément | |
| `load_without_direction` | oui | Direction « face » impossible | effort | |
| `single_load_case` | non | Un seul cas | | |
| `load_on_support` | non | Une face chargée est aussi fixée | effort, fixation | |
| `preserved_thin` | non | Épaisseur de moins de 2 mm | élément | `thickness_mm` |

- Un élément signalé `face_missing` est ignoré par les autres contrôles. S'il était la seule fixation, `no_support` n'est pas ajouté.
- `part_free` n'est pas cherché sans fixation.
- Un même recouvrement n'est signalé qu'une fois par paire d'éléments.

## Préférences (`preferences.py`)

| Champ | Type | Règle |
|---|---|---|
| `Preferences.force_unit` | `N` ou `kg` | `kg` par défaut, y compris pour un fichier antérieur |

## État de l'interface (`lib/study/studyStore.ts`)

| État | Sens |
|---|---|
| `tool` | Outil ouvert : sorte, élément modifié ou création, saisie. Vide si aucun |
| `hidden` | Identifiants des éléments masqués |
| `shownCaseId` | Cas affiché : il reçoit les nouveaux efforts, et les flèches des autres sont estompées. Le premier s'il n'existe plus |
| `selectedId` | Élément choisi dans le navigateur |
| `wanted` | Champ qui doit prendre le clavier : matière ou masse visée |

Rien de cela n'est enregistré ni annulable. Tout est vidé quand un autre projet s'ouvre. Un changement d'étude active ferme l'outil.

L'historique de `projectStore` garde des paires `studies` et `active_study_id`.

## Transitions d'un outil

```text
fermé ──ouvrir (création ou modification)──► ouvert ──OK──► fermé, une modification de l'étude
                                               │
                                               └──Annuler, Échap, Ctrl+Z, autre étape, autre étude, projet fermé──► fermé, étude inchangée
```

Ouvrir un second outil abandonne le premier. « OK » est grisé, avec la raison, tant que la saisie n'est pas valable ou que le moteur est arrêté.
