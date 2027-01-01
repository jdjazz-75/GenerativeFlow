import shutil

import pytest

from app.core.config import Settings
from tests.conftest import run_server
from tests.support.importer import Importer

READINGS = dict.fromkeys(("import_step", "open_project"), "tests.support.jobs:scripted_import")
SCRIPTED = READINGS | {"analyse": "tests.support.jobs:scripted_analysis"}


@pytest.fixture(scope="session")
def shared_importer(tmp_path_factory, parts):
    """One server for the tests that only read parts: loading the CAD kernel takes a few seconds."""
    folder = tmp_path_factory.mktemp("shared")
    settings = Settings(data_dir=folder / "data", frontend_dir=folder / "dist", compute_threads=3)
    with run_server(settings, SCRIPTED) as server:
        yield Importer(server, parts)


@pytest.fixture
def importer(shared_importer):
    """Without any project, open or not."""
    shared_importer.drop_choice()
    assert shared_importer.close().status_code == 204
    shutil.rmtree(shared_importer.projects_dir, ignore_errors=True)
    return shared_importer
