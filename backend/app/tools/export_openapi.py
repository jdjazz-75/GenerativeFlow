"""Write the OpenAPI schema from which the TypeScript types are generated."""

import json
import sys
import tempfile
from pathlib import Path

from app.core.config import PROJECT_DIR, Settings
from app.main import create_app

OPENAPI_PATH = PROJECT_DIR / "frontend" / "src" / "lib" / "api" / "openapi.json"


def render_openapi() -> str:
    app = create_app(Settings(data_dir=Path(tempfile.gettempdir())))
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"


def main() -> int:
    content = render_openapi()
    if "--check" in sys.argv[1:]:
        if OPENAPI_PATH.is_file() and OPENAPI_PATH.read_text(encoding="utf-8") == content:
            return 0
        print("Types de l'API perimes : lancer « npm run gen:api » dans frontend/")
        return 1
    OPENAPI_PATH.parent.mkdir(parents=True, exist_ok=True)
    OPENAPI_PATH.write_text(content, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
