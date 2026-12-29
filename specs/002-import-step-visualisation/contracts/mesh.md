# Contrat : maillage binaire

Fichier `mesh.bin`, servi par `GET /api/model/meshes/{id}`. Petit-boutiste, sans compression.

| Ordre | Contenu | Type | Taille |
|---|---|---|---|
| 1 | Signature : `GFM1` | 4 octets ASCII | 4 |
| 2 | Nombre de sommets V, de triangles T, d'extrémités d'arêtes E | 3 × `uint32` | 12 |
| 3 | Positions | `float32` | 12 V |
| 4 | Normales sortantes, unitaires | `float32` | 12 V |
| 5 | Triangles : trois numéros de sommets, sens direct vu de l'extérieur | `uint32` | 12 T |
| 6 | Arêtes : une paire de points par segment | `float32` | 12 E |

Règles :

- Positions et arêtes en mm, dans le repère de la pièce (Z vers le haut), relatives à `origin_mm`.
- E est pair. Chaque section commence à un multiple de 4 octets : elle se lit sans copie.
- Les sommets et les triangles d'une même face (ou d'un même solide, pour un choix) se suivent. Les plages sont dans `MeshRange`.
- Le maillage est fermé et orienté vers l'extérieur ; l'écart à la géométrie est inférieur à 0,05 mm.
