from pydantic import BaseModel


class SystemInfo(BaseModel):
    version: str
    cpu_name: str
    memory_gb: float
    cpu_threads: int
    cpu_threads_used: int
    log_dir: str
