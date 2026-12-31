"""Names of projects, which are also names of Windows folders."""

import os
import re
import unicodedata
from collections.abc import Iterator
from itertools import count
from pathlib import PurePath

from app.core.errors import AppError
from app.schemas.common import ErrorCode

MAX_LENGTH = 100
"""A whole path is limited to 260 characters, and the documents may already be deep."""
FALLBACK = "GenerativeFlow"
FORBIDDEN = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
NUMBER = re.compile(r" \((\d{1,6})\)$")


def check_name(name: str) -> None:
    """Refuse a name with its reason. Windows itself accepts some that other programs cannot open."""

    def refuse(code: ErrorCode, **params: str | float) -> AppError:
        return AppError(code, params, status=422)

    if not name.strip():
        raise refuse(ErrorCode.NAME_EMPTY)
    if found := FORBIDDEN.search(name):
        character = found[0]
        raise refuse(
            ErrorCode.NAME_CHARACTER,
            character=character if character.isprintable() else f"U+{ord(character):04X}",
        )
    if name[-1] in ". ":  # Windows removes them without a word
        raise refuse(ErrorCode.NAME_ENDING)
    if os.path.isreserved(name):
        raise refuse(ErrorCode.NAME_RESERVED, name=name)
    if len(name) > MAX_LENGTH:
        raise refuse(ErrorCode.NAME_TOO_LONG, limit=MAX_LENGTH)


def with_usual_accents(name: str) -> str:
    """An accent may be written apart from its letter, as on a Mac: two names would look the same."""
    return unicodedata.normalize("NFC", name)


def name_from_file(file_name: str) -> str:
    """The closest suitable name: nobody typed this one, so nobody is asked to correct it."""
    stem = with_usual_accents(PurePath(file_name.replace(":", "_")).stem)
    name = FORBIDDEN.sub("_", stem).strip()[:MAX_LENGTH].rstrip(". ") or FALLBACK
    return f"_{name}"[:MAX_LENGTH] if os.path.isreserved(name) else name


def numbered(name: str) -> Iterator[str]:
    """This name, then the same with a number: `part`, `part (2)`, `part (3)`…"""
    yield name
    found = NUMBER.search(name)
    base, first = (name[: found.start()], int(found[1]) + 1) if found else (name, 2)
    for number in count(first):
        suffix = f" ({number})"
        yield base[: MAX_LENGTH - len(suffix)].rstrip() + suffix
