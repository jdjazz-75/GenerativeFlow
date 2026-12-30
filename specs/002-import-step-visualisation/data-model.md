# Modèle de données : Import STEP et visualisation

Longueurs en mm, aires en mm², volumes en mm³. `Vec3` = `(x, y, z)`. L'interface convertit le volume en cm³ à l'affichage.

## ModelState (réponse de `GET /api/model`)

| Champ | Type | Règle |
|---|---|---|
| `part` | `Part` ou vide | Pièce en cours |
| `choice` | `SolidChoice` ou vide | Choix de solide en attente. La pièce en cours, s'il y en a une, reste installée |

## Part (pièce)

| Champ | Type | Règle |
|---|---|---|
| `id` | texte | Unique, jamais affiché. Désigne aussi le maillage |
| `file_name` | texte | Nom d'origine, avec extension |
| `size_mm` | `Vec3` | Dimensions selon X, Y, Z, sur la géométrie exacte |
| `origin_mm` | `Vec3` | Centre de l'encombrement ; les positions du maillage y sont relatives |
| `volume_mm3` | nombre > 0 | Géométrie exacte |
| `unit` | `LengthUnit` ou vide | Unité du dessin : déclarée par le fichier, ou corrigée. Vide si inconnue |
| `is_size_doubtful` | booléen | Vrai si la plus grande dimension est inférieure à 1 mm ou supérieure à 1000 mm |
| `has_ignored_shapes` | booléen | Le fichier contenait aussi des surfaces ou des courbes isolées, ou un solide incomplet |
| `faces` | liste de `Face` | Le rang dans la liste est le numéro de la face |
| `holes` | liste de `Hole` | Du plus petit au plus grand diamètre |

`LengthUnit` : `mm`, `cm`, `m`, `inch`, `foot`, `micrometre`. Corrections proposées : `mm`, `cm`, `m`, `inch`.

## Face

| Champ | Type | Règle |
|---|---|---|
| `kind` | `plane`, `cylinder`, `other` | |
| `area_mm2` | nombre > 0 | Géométrie exacte |
| `center` | `Vec3` | Centre de gravité de la surface |
| `direction` | `Vec3` ou vide | Normale sortante d'un plan, axe d'un cylindre, vide sinon |
| `radius_mm` | nombre ou vide | Pour un cylindre |
| `mesh` | `MeshRange` | Triangles et sommets de cette face |
| `smooth_neighbours` | liste de numéros | Faces voisines sans arête vive (US4) |

`kind`, `area_mm2`, `center` et `direction` forment la signature utilisée par la feature 011.

## Hole (perçage)

| Champ | Type | Règle |
|---|---|---|
| `faces` | liste de numéros | Au moins un. Une face appartient à un perçage au plus |
| `diameter_mm` | nombre > 0 | |
| `axis` | `Vec3` | Unitaire, sens normalisé : première composante non nulle positive |
| `center` | `Vec3` | Milieu du perçage, sur l'axe |
| `length_mm` | nombre > 0 | Étendue de la paroi le long de l'axe |

## SolidChoice (choix de solide)

| Champ | Type | Règle |
|---|---|---|
| `id` | texte | Désigne aussi le maillage de tous les solides |
| `file_name` | texte | |
| `origin_mm` | `Vec3` | Comme pour `Part` |
| `solids` | liste de `SolidCandidate` | Au moins deux, du plus gros au plus petit |

**SolidCandidate** : `index` (rang dans le fichier, à renvoyer pour choisir), `name` (texte ou vide), `size_mm`, `volume_mm3`, `mesh` (`MeshRange`).

## MeshRange

| Champ | Type | Règle |
|---|---|---|
| `first_triangle`, `triangle_count` | entiers | Plages contiguës, sans trou ni recouvrement, dans l'ordre des faces |
| `first_vertex`, `vertex_count` | entiers | Idem. Aucun sommet n'est partagé entre deux plages |

Format du maillage : [contracts/mesh.md](contracts/mesh.md).

## Vie d'un import

```text
aucune pièce ─┐
              ├─ import ─► un solide ─────────────────────► pièce en cours
pièce en cours┘        ├─► plusieurs solides ─► choix ─OK─► pièce en cours
                       │                          └─Annuler ou nouvel import─► état précédent
                       └─► échec ou annulation ──────────► état précédent
pièce en cours ── correction d'unité ────────────────────► pièce en cours, à la bonne taille
```

- Une pièce ou un choix n'est remplacé que par un import réussi.
- Un nouvel import réussi efface un choix en attente.
- Chaque changement augmente `model_revision`.

## Compléments aux schémas de la feature 001

| Schéma | Ajout |
|---|---|
| `EngineEvent` | `model_revision` : entier, 0 au démarrage |
| `JobKind` | `import_step`. `POST /api/jobs` n'accepte toujours que `demo` |
| `JobStage` | `reading`, `analysing`, `meshing` |
| `ErrorCode` | voir ci-dessous |

| Code | Cas | Paramètres |
|---|---|---|
| `unsupported_format` | Extension autre que `.step` ou `.stp` | `extension` |
| `mesh_format` | STL, OBJ ou 3MF : conseil d'exporter en STEP | `extension` |
| `file_too_large` | Plus de 200 Mo | `limit_mb` |
| `step_unreadable` | Le fichier n'est pas du STEP, ou il est abîmé, même s'il donne un solide aux mesures fausses ou à la surface trouée | |
| `no_closed_solid` | Aucun solide fermé | |
| `model_changed` | La pièce ou le choix a changé entre-temps | |

L'interface en ajoute deux, sans demande au moteur : `several_files` (plusieurs fichiers déposés) et `file_unreadable` (fichier déplacé ou verrouillé par Windows).

## État de l'interface (jamais envoyé au moteur)

| État | Contenu |
|---|---|
| Affichage | mode (`shaded_edges`, `shaded`, `transparent`), plan de coupe : axe, position en mm, côté, actif |
| Désignation | plage survolée, plages choisies (faces, ou solide pendant un choix) |
| Avertissement d'unité | identifiant de la pièce dont la taille a été confirmée |

## Fichiers

```text
%LOCALAPPDATA%\GenerativeFlow\session\      vidé à chaque démarrage
└── <id>\
    ├── source.step         copie du fichier importé
    ├── mesh.bin
    └── description.json     Part ou SolidChoice, sans `id` ni `file_name`
```

Le serveur garde en mémoire, pour la pièce en cours, le rang du solide importé : une correction d'unité relit le même.
