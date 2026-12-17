import os
import sys
import types
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
sys.path.insert(0, str(BACKEND_DIR / "tests"))

# Use the separate test database (set before db.database is imported;
# load_dotenv does not override variables that are already set).
os.environ["DATABASE_URL"] = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://riskai:riskai@localhost:5433/riskai_test",
)

# Stub out the heavy ML modules so tests don't load CodeBERT / Phi-2.
classifier_stub = types.ModuleType("services.classifier")
classifier_stub.predict_pr = lambda text: {"label": "high_risk", "confidence": 0.9312}
explanation_stub = types.ModuleType("services.explanation")
explanation_stub.generate_explanation = lambda text, title=None, filenames=None: "Auth check removed."
sys.modules["services.classifier"] = classifier_stub
sys.modules["services.explanation"] = explanation_stub

from fastapi.testclient import TestClient  # noqa: E402

from app import app  # noqa: E402
from sqlalchemy import text  # noqa: E402

from db.database import engine, init_db  # noqa: E402
import routes.analyze as analyze_module  # noqa: E402


def reset_schema():
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS pr_analyses, alembic_version"))


@pytest.fixture(autouse=True)
def clean_db():
    # Build the schema through the real Alembic migrations.
    reset_schema()
    init_db()
    yield


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(
        analyze_module, "fetch_pr_diff", lambda url, token=None: ("+const total = items.length\n", ["src/app.js"])
    )
    monkeypatch.setattr(
        analyze_module,
        "fetch_pr_info",
        lambda owner, repo, number, token=None: {
            "title": "Remove auth check", "author": "dev",
            "files_changed": 2, "additions": 5, "deletions": 9,
        },
    )
    with TestClient(app) as c:
        yield c


@pytest.fixture
def github(monkeypatch):
    """Fake GitHub API (no network); register responses with github.add(...)."""
    import utils.github as gh
    import routes.github as routes_github
    from tests_helpers import FakeGitHub

    fake = FakeGitHub()
    monkeypatch.setattr(gh.requests, "request", fake.request)
    monkeypatch.setattr(gh, "GITHUB_TOKEN", None)
    monkeypatch.setattr(routes_github, "GITHUB_TOKEN", None)
    return fake
