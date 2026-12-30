"""What only Windows can tell: where the user keeps documents."""

import ctypes
import logging
import uuid
from ctypes import wintypes
from pathlib import Path

logger = logging.getLogger(__name__)

DOCUMENTS = uuid.UUID("FDD39AD0-238F-46AF-ADB4-6C85480369C7")


def documents_dir() -> Path:
    """The real folder: OneDrive, or the user, may have moved it out of the user's folder."""
    path = ctypes.c_wchar_p()
    get_folder = ctypes.windll.shell32.SHGetKnownFolderPath
    get_folder.argtypes = [ctypes.c_char_p, wintypes.DWORD, wintypes.HANDLE, ctypes.POINTER(ctypes.c_wchar_p)]
    free = ctypes.windll.ole32.CoTaskMemFree
    free.argtypes = [ctypes.c_wchar_p]
    error = get_folder(DOCUMENTS.bytes_le, 0, None, ctypes.byref(path))
    try:
        if error == 0 and path.value:
            return Path(path.value)
    finally:
        free(path)
    logger.warning("Windows does not say where the documents are: error %#x", error & 0xFFFFFFFF)
    return Path.home() / "Documents"
