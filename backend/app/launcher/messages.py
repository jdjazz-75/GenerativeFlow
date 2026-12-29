"""Texts of the command window.

The only texts written on the Python side: they are shown when there is no interface yet.
"""

import json
from pathlib import Path

TEXTS: dict[str, dict[str, str]] = {
    "fr": {
        "starting": "GenerativeFlow démarre…",
        "ready": "GenerativeFlow est prêt : {url}\n"
        "Gardez cette fenêtre ouverte. La fermer arrête l'application.",
        "other_port": "L'adresse habituelle (port {usual}) est occupée par un autre logiciel. "
        "Port utilisé : {port}.",
        "already_running": "GenerativeFlow est déjà lancé : ouverture de {url}",
        "not_answering": "GenerativeFlow est déjà lancé mais ne répond pas.\n"
        "Fermez son autre fenêtre de commande, puis relancez start.bat.",
        "no_port": "Aucune adresse libre entre les ports {first} et {last}.\n"
        "Fermez un logiciel qui les utilise, puis relancez start.bat.",
        "folder_unusable": "GenerativeFlow ne peut pas utiliser son dossier : {folder}\n"
        "Vérifiez que vous pouvez y écrire et qu'il reste de la place sur le disque, "
        "puis relancez start.bat.",
        "unexpected": "GenerativeFlow s'est arrêté à cause d'une erreur inattendue.\n"
        "Lancez {install}, puis relancez start.bat.\n"
        "Si l'erreur revient, sa cause est notée dans {log}",
        "missing": "L'installation est incomplète :",
        "dependencies": "les composants Python sont absents ou ont changé",
        "interface": "l'interface n'est pas construite",
        "interface_outdated": "l'interface construite est plus ancienne que son code",
        "run_install": "Commande à lancer : {command}",
    },
    "en": {
        "starting": "GenerativeFlow is starting…",
        "ready": "GenerativeFlow is ready: {url}\nKeep this window open. Closing it stops the application.",
        "other_port": "The usual address (port {usual}) is used by another program. Port in use: {port}.",
        "already_running": "GenerativeFlow is already running: opening {url}",
        "not_answering": "GenerativeFlow is already running but does not answer.\n"
        "Close its other command window, then run start.bat again.",
        "no_port": "No free address between ports {first} and {last}.\n"
        "Close a program that uses them, then run start.bat again.",
        "folder_unusable": "GenerativeFlow cannot use its folder: {folder}\n"
        "Check that you can write in it and that the disk is not full, then run start.bat again.",
        "unexpected": "GenerativeFlow stopped because of an unexpected error.\n"
        "Run {install}, then start.bat again.\n"
        "If the error comes back, its cause is written in {log}",
        "missing": "The installation is incomplete:",
        "dependencies": "the Python components are missing or have changed",
        "interface": "the interface has not been built",
        "interface_outdated": "the built interface is older than its code",
        "run_install": "Command to run: {command}",
    },
}


def preferred_language(data_dir: Path) -> str:
    try:
        language = json.loads((data_dir / "preferences.json").read_text(encoding="utf-8"))["language"]
    except (OSError, ValueError, KeyError, TypeError):
        return "fr"
    return language if isinstance(language, str) and language in TEXTS else "fr"
