# Contrat : dossier d'un projet

Ce format est lu par toutes les versions suivantes de l'application. Le modifier demande une fonction de mise à jour (R14 de [research.md](../research.md)).

```text
Documents\GenerativeFlow\
  Équerre\                     le nom du dossier est le nom du projet
    project.json               contenu du projet, UTF-8
    project.previous.json      l'enregistrement d'avant
    project.v1.json            seulement après une mise à jour : le fichier de l'ancienne version
    model.step                 le STEP d'origine, octet pour octet
    thumbnail.png              image de la pièce, 320 × 200, facultative
    results\                   réservé aux features de calcul
```

Exemple de `project.json` :

```json
{
  "schema_version": 1,
  "app_version": "0.1.0",
  "modified_at": "2026-12-30T17:05:12Z",
  "note": "Support de la boîte aux lettres",
  "model": { "file_name": "Équerre.step", "solid_index": null, "unit": null },
  "study": {
    "material": {
      "name": "PLA",
      "young_modulus_mpa": 3000.0,
      "poisson_ratio": 0.35,
      "tensile_strength_mpa": 45.0,
      "layer_strength_percent": 55.0,
      "density_g_cm3": 1.24,
      "note": ""
    }
  }
}
```

Règles :

- Un dossier est un projet s'il contient `project.json` ou `project.previous.json`. Les autres sont ignorés.
- `project.json` et `model.step` suffisent pour ouvrir un projet. Le reste peut manquer.
- Un champ inconnu est ignoré à la lecture.
- Aucun chemin n'est écrit dans le fichier : le dossier se copie et se déplace librement.
- Les dossiers `.generativeflow-` suivis de 32 chiffres hexadécimaux sont des projets en cours de création. L'application les efface d'elle-même. Un nom qui y ressemble seulement est un projet comme un autre.
