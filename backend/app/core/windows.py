"""What only Windows can do: say where the user keeps documents, and take back what is deleted."""

import ctypes
import logging
import uuid
import winreg
from ctypes import wintypes
from pathlib import Path

from send2trash import send2trash

logger = logging.getLogger(__name__)

DOCUMENTS = uuid.UUID("FDD39AD0-238F-46AF-ADB4-6C85480369C7")
DRIVE_FIXED = 3
RECYCLE_BINS = r"Software\Microsoft\Windows\CurrentVersion\Explorer\BitBucket\Volume"
"""One key for each disk. What the user never changed may be missing."""
POLICIES = r"Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"


class RecycleBinUnavailableError(Exception):
    """The recycle bin cannot take this folder, which is still there."""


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


def recycle(path: Path) -> None:
    """Send a folder to the recycle bin.

    Windows deletes for good, without a word, what the bin cannot take: ask before, not after.
    """
    if not _bin_takes(path):
        raise RecycleBinUnavailableError(path)
    send2trash(path)
    if path.exists():
        raise PermissionError(f"{path} is still there")


def _bin_takes(path: Path) -> bool:
    volume = _volume(path)
    if volume is None or _drive_type(volume[0]) != DRIVE_FIXED:
        return False
    for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        if _registry_number(root, POLICIES, "NoRecycleFiles"):
            return False
    settings = f"{RECYCLE_BINS}\\{volume[1]}"
    if _registry_number(winreg.HKEY_CURRENT_USER, settings, "NukeOnDelete"):
        return False
    capacity_mb = _registry_number(winreg.HKEY_CURRENT_USER, settings, "MaxCapacity")
    size = sum(file.stat().st_size for file in path.rglob("*") if file.is_file())
    return capacity_mb is None or size <= capacity_mb * 1024 * 1024


def _volume(path: Path) -> tuple[str, str] | None:
    """The root of the disk, and the name that Windows gives it: `C:\\` and `{f4e97e05-…}`."""
    kernel = ctypes.windll.kernel32
    root, name = ctypes.create_unicode_buffer(32_768), ctypes.create_unicode_buffer(64)
    if not kernel.GetVolumePathNameW(str(path), root, len(root)):
        return None
    if not kernel.GetVolumeNameForVolumeMountPointW(root, name, len(name)):
        return None  # such as a network folder
    return root.value, name.value.removeprefix("\\\\?\\Volume").removesuffix("\\")


def _drive_type(root: str) -> int:
    return int(ctypes.windll.kernel32.GetDriveTypeW(root))


def _registry_number(root: int, key: str, name: str) -> int | None:
    try:
        with winreg.OpenKey(root, key) as opened:
            return int(winreg.QueryValueEx(opened, name)[0])
    except (OSError, ValueError, TypeError):
        return None
