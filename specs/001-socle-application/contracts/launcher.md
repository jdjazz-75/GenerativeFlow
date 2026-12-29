# Contrat : installation et lancement

## `install.bat`

- Vérifie Python 3.13 et Node 22.13 ou plus, sinon indique quoi installer.
- Crée `backend/.venv` s'il manque, installe `requirements.lock`, installe et construit le frontend, puis écrit l'empreinte d'installation.
- Relançable à tout moment. Code de sortie 0 si tout a réussi, 1 sinon ; la fenêtre reste ouverte.

## `start.bat`

- Fonctionne depuis n'importe quel dossier courant, et dans un chemin avec espaces ou accents.
- Si `backend/.venv` manque : message et commande `install.bat`, fenêtre maintenue ouverte.
- Sinon, lance `python -m app` dans la même console.

## `python -m app`

| Situation | Effet | Code de sortie |
|---|---|---|
| Dépendances ou interface absentes ou périmées | Message avec ce qui manque et `install.bat` | 2 |
| Application déjà lancée | Ouvre un onglet sur l'instance en cours | 0 |
| Déjà lancée mais sans réponse après 15 s | Message : fermer l'autre fenêtre, puis relancer | 3 |
| Aucun port libre de 8421 à 8430 | Message | 4 |
| Dossier de données inutilisable, ou erreur imprévue | Message avec quoi faire ; le détail technique va dans le journal | 5 |
| Démarrage normal | Affiche l'adresse, ouvre le navigateur sur `/#start` (écran d'accueil) quand le serveur répond, tourne jusqu'à la fermeture | 0 |

Si le port utilisé n'est pas 8421, la fenêtre l'indique.

| Variable d'environnement | Effet |
|---|---|
| `GENERATIVEFLOW_DATA_DIR` | Remplace `%LOCALAPPDATA%\GenerativeFlow` |
| `GENERATIVEFLOW_NO_BROWSER` | `1` : n'ouvre pas le navigateur |
