"""The fast tests, in three parts that run at the same time: one after the other, they take too long.

In backend/ :
.venv\\Scripts\\python.exe -m tests.fast

What follows the command is given to pytest, for each part.
"""

import subprocess
import sys
import time

READING_PARTS = [
    f"tests/integration/test_{name}.py"
    for name in ("analyses", "model_import", "study_checks", "thumbnails", "workspace")
]
"""The longest ones. They share a server, which takes a few seconds to load the CAD kernel."""

PARTS = {
    "unit": ["tests/unit"],
    "integration, on parts": READING_PARTS,
    "integration, the others": ["tests/integration", *(f"--ignore={path}" for path in READING_PARTS)],
}


def main() -> int:
    start = time.monotonic()
    command = [sys.executable, "-m", "pytest", "-q", "-m", "not slow", *sys.argv[1:]]
    running = {
        name: subprocess.Popen([*command, *what], stdout=subprocess.PIPE) for name, what in PARTS.items()
    }
    for name, process in running.items():
        output, _ = process.communicate()
        print(f"--- {name}", flush=True)
        sys.stdout.buffer.write(output)
    print(f"--- {time.monotonic() - start:.0f} s")
    return max(process.returncode for process in running.values())


if __name__ == "__main__":
    sys.exit(main())
