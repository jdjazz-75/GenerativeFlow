"""What the « About » page says about this PC."""

import os
import platform
import winreg

import psutil

from app.core.config import Settings, app_version
from app.schemas.system import SystemInfo

CPU_KEY = r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"


def read_system_info(settings: Settings) -> SystemInfo:
    return SystemInfo(
        version=app_version(),
        cpu_name=_cpu_name(),
        memory_gb=round(psutil.virtual_memory().total / 2**30, 1),
        cpu_threads=os.cpu_count() or 1,
        cpu_threads_used=settings.compute_threads,
        log_dir=str(settings.log_dir),
    )


def open_log_folder(settings: Settings) -> None:
    """Show the folder in Windows Explorer. The path never comes from the request."""
    settings.log_dir.mkdir(parents=True, exist_ok=True)
    os.startfile(settings.log_dir)


def _cpu_name() -> str:
    """The name Windows shows. `platform.processor()` only gives a family number."""
    try:
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, CPU_KEY) as key:
            return " ".join(str(winreg.QueryValueEx(key, "ProcessorNameString")[0]).split())
    except OSError:
        return platform.processor()
