# Contrat : résultats à la surface (`surface.bin`, format GFR1)

Écrit par `engine/fem/surface_file.py`, lu par `frontend/src/lib/analysis/surfaceFile.ts`. Un même fichier d'essai vérifie les deux.

Nombres en petit-boutiste, sans séparateur. Les positions sont relatives à l'origine du maillage de la pièce, comme dans [GFM1](../../002-import-step-visualisation/contracts/mesh.md).

## En-tête

| Position | Type | Contenu |
|---|---|---|
| 0 | 4 octets | `GFR1` |
| 4 | uint32 | V, nombre de sommets |
| 8 | uint32 | T, nombre de triangles |
| 12 | uint32 | P, nombre de points des arêtes, deux par segment |
| 16 | uint32 | C, nombre de cas de charge |

## Géométrie, une fois

| Bloc | Type | Taille |
|---|---|---|
| Positions des sommets (mm) | float32 | 3 V |
| Normales, vers l'extérieur | float32 | 3 V |
| Triangles | uint32 | 3 T |
| Points des arêtes (mm) | float32 | 3 P |

## Valeurs, pour chaque cas, dans l'ordre de `Analysis.cases`

| Bloc | Type | Taille |
|---|---|---|
| Peu fiable : 1 dans la bande de 2 voxels, 0 ailleurs | float32 | V |
| Déplacement des sommets (mm) | float32 | 3 V |
| Von Mises (MPa) | float32 | V |
| Traction ou compression la plus forte, avec son signe (MPa) | float32 | V |
| Déplacement des points des arêtes (mm) | float32 | 3 P |

- Taille totale, en octets : 20 + 4 × (6 V + 3 T + 3 P) + 4 C × (6 V + 3 P).
- La bande peu fiable est dans chaque cas : deux cas n'ont pas leurs efforts au même endroit.
- Les triangles forment une surface fermée si celle de la pièce l'est : deux sommets de même position ont le même déplacement.
- Une taille de fichier qui ne correspond pas à l'en-tête vaut une analyse abîmée : elle est ignorée.
