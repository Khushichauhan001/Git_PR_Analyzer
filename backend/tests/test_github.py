import pytest
from sqlalchemy import inspect, text

import routes.analyze as analyze_module
import utils.github as gh
from db.database import engine, init_db
from tests_helpers import FakeGitHub

REPO = {
    "full_name": "acme/api", "name": "api", "owner": {"login": "acme"},
    "description": "API", "private": False, "default_branch": "main",
    "language": "Python", "stargazers_count": 3, "updated_at": "2026-11-01T00:00:00Z",
    "html_url": "https://github.com/acme/api",
}


def pull(number, head, base="main", merged=False):
    return {
        "number": number, "title": f"PR {number}", "state": "closed" if merged else "open",
        "draft": False, "merged_at": "2026-11-02T00:00:00Z" if merged else None,
        "user": {"login": "dev"}, "head": {"ref": head}, "base": {"ref": base},
        "html_url": f"https://github.com/acme/api/pull/{number}",
        "created_at": "2026-11-01T00:00:00Z", "updated_at": "2026-11-01T00:00:00Z",
    }


@pytest.fixture
def github(monkeypatch):
    fake = FakeGitHub()
    monkeypatch.setattr(gh.requests, "request", fake.request)
    monkeypatch.setattr(gh, "GITHUB_TOKEN", None)
    import routes.github as routes_github
    monkeypatch.setattr(routes_github, "GITHUB_TOKEN", None)
    return fake


def test_status_anonymous_and_with_user_token(client, github):
    github.add("/rate_limit", {"rate": {"limit": 60, "remaining": 59}})
    github.add("/user", {"login": "khushi", "avatar_url": "a.png"})

    anon = client.get("/github/status").json()
    assert anon["connected"] is False and anon["source"] == "none" and anon["login"] is None

    user = client.get("/github/status", headers={"X-GitHub-Token": "ghp_user"}).json()
    assert user["connected"] is True and user["source"] == "user" and user["login"] == "khushi"
    assert github.calls[-1]["headers"]["Authorization"] == "Bearer ghp_user"


def test_invalid_token_returns_401_with_message(client, github):
    github.add("/rate_limit", {"message": "Bad credentials"}, status=401)
    res = client.get("/github/status", headers={"X-GitHub-Token": "bad"})
    assert res.status_code == 401
    assert "invalid or expired" in res.json()["detail"]


def test_rate_limit_maps_to_429(client, github):
    github.add("/repos/acme/api", {"message": "rate limited"}, status=403, headers={"X-RateLimit-Remaining": "0"})
    res = client.get("/github/repos/acme/api")
    assert res.status_code == 429


def test_repos_lookup_by_url_search_and_own(client, github):
    github.add("/repos/acme/api", REPO)
    github.add("/search/repositories", {"items": [REPO]})
    github.add("/user/repos", [REPO])

    by_url = client.get("/github/repos", params={"q": "https://github.com/acme/api.git"}).json()
    assert by_url[0]["full_name"] == "acme/api" and by_url[0]["default_branch"] == "main"

    assert client.get("/github/repos", params={"q": "fastapi auth"}).json()[0]["name"] == "api"
    assert client.get("/github/repos").json() == []  # anonymous: no "own" repos
    assert len(client.get("/github/repos", headers={"X-GitHub-Token": "t"}).json()) == 1


def test_branches_paginate(client, github):
    page1 = [{"name": f"b{i}", "protected": False, "commit": {"sha": "x"}} for i in range(100)]
    page2 = [{"name": "feature/login", "protected": True, "commit": {"sha": "y"}}]
    github.add("/repos/acme/api/branches", lambda params: page1 if params["page"] == 1 else page2)

    names = [b["name"] for b in client.get("/github/repos/acme/api/branches").json()]
    assert len(names) == 101 and names[-1] == "feature/login"


def test_pulls_filtered_by_branch(client, github):
    github.add("/repos/acme/api/pulls", [pull(1, "feature/login"), pull(2, "fix"), pull(3, "release", base="feature/login", merged=True)])

    res = client.get("/github/repos/acme/api/pulls", params={"branch": "feature/login", "state": "all"}).json()
    assert [p["number"] for p in res] == [1, 3]
    assert res[1]["state"] == "merged"
    assert github.calls[-1]["params"]["state"] == "all"


def test_pr_files_are_paginated_beyond_30(github):
    page1 = [{"patch": f"+line{i}"} for i in range(100)]
    page2 = [{"patch": "+last"}, {"filename": "binary.png"}]
    github.add("/repos/acme/api/pulls/9/files", lambda params: page1 if params["page"] == 1 else page2)

    code = gh.fetch_pr_files("https://github.com/acme/api/pull/9", token="t")
    assert code.count("\n") == 101 and code.endswith("+last\n")


def test_predict_forwards_user_token(client, github, monkeypatch):
    monkeypatch.setattr(analyze_module, "fetch_pr_diff", gh.fetch_pr_diff)
    monkeypatch.setattr(analyze_module, "fetch_pr_info", gh.fetch_pr_info)
    github.add("/repos/acme/api/pulls/5", {"title": "Drop auth", "user": {"login": "eve"}, "changed_files": 1, "additions": 0, "deletions": 1})
    github.add("/repos/acme/api/pulls/5/files", [{"patch": "- verifyToken(user)"}])

    res = client.post("/predict", json={"pr_url": "https://github.com/acme/api/pull/5"}, headers={"X-GitHub-Token": "ghp_user"})
    body = res.json()
    assert res.status_code == 200 and body["source"] == "pr"
    assert body["title"] == "Drop auth" and body["author"] == "eve" and body["deletions"] == 1
    assert all(c["headers"]["Authorization"] == "Bearer ghp_user" for c in github.calls)


def test_predict_empty_diff_returns_422(client, monkeypatch):
    monkeypatch.setattr(analyze_module, "fetch_pr_diff", lambda url, token=None: ("", []))
    res = client.post("/predict", json={"pr_url": "https://github.com/acme/api/pull/5"})
    assert res.status_code == 422


def test_branch_analysis_default_base_and_history(client, github):
    github.add("/repos/acme/api", REPO)
    github.add("/repos/acme/api/compare/main...feature/login", {
        "files": [{"filename": "auth.py", "patch": "- auth()", "additions": 0, "deletions": 1}],
        "ahead_by": 2, "commits": [{"author": {"login": "eve"}}],
    })

    res = client.post("/predict/branch", json={"repo": "acme/api", "branch": "feature/login"})
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "branch" and body["branch"] == "feature/login" and body["base_branch"] == "main"
    assert body["pr_number"] is None and body["saved"] is True
    assert body["pr_url"] == "https://github.com/acme/api/compare/main...feature/login"
    assert body["title"] == "feature/login → main" and body["author"] == "eve"
    assert body["files_changed"] == 1 and body["deletions"] == 1

    history = client.get("/history").json()
    assert history[0]["source"] == "branch"


def test_branch_same_as_base_rejected(client, github):
    res = client.post("/predict/branch", json={"repo": "acme/api", "branch": "dev", "base": "dev"})
    assert res.status_code == 422


def test_branch_not_found(client, github):
    github.add("/repos/acme/api/compare/main...nope", {"message": "Not Found"}, status=404)
    res = client.post("/predict/branch", json={"repo": "acme/api", "branch": "nope", "base": "main"})
    assert res.status_code == 404


def test_legacy_table_is_stamped_and_upgraded():
    # Simulate the table created before Alembic (no alembic_version, old columns).
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS pr_analyses, alembic_version"))
        conn.execute(text("""
            CREATE TABLE pr_analyses (
                id SERIAL PRIMARY KEY, pr_url VARCHAR(500) NOT NULL, owner VARCHAR(255) NOT NULL,
                repo VARCHAR(255) NOT NULL, pr_number INTEGER NOT NULL, label VARCHAR(32) NOT NULL,
                severity VARCHAR(16) NOT NULL, confidence FLOAT NOT NULL, explanation TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL)
        """))
        conn.execute(text("""
            INSERT INTO pr_analyses (pr_url, owner, repo, pr_number, label, severity, confidence, explanation, created_at)
            VALUES ('https://github.com/a/b/pull/1', 'a', 'b', 1, 'low_risk', 'Safe', 0.9, 'ok', now())
        """))

    init_db()

    columns = {c["name"] for c in inspect(engine).get_columns("pr_analyses")}
    assert {"source", "branch", "base_branch"} <= columns
    with engine.connect() as conn:
        assert conn.execute(text("SELECT source FROM pr_analyses")).scalar() == "pr"  # old row kept
        assert conn.execute(text("SELECT version_num FROM alembic_version")).scalar() == "0005"
    assert {"title", "author", "feedback", "model_severity", "scan_findings"} <= columns


def test_pull_files_and_compare_files(client, github):
    big = "+" + "x" * 25000
    github.add("/repos/acme/api/pulls/3/files", [
        {"filename": "a.py", "status": "modified", "additions": 1, "deletions": 0, "patch": "+a"},
        {"filename": "big.py", "status": "added", "additions": 1, "deletions": 0, "patch": big},
        {"filename": "img.png", "status": "added"},
    ])
    files = client.get("/github/repos/acme/api/pulls/3/files").json()
    assert [f["filename"] for f in files] == ["a.py", "big.py", "img.png"]
    assert files[1]["patch_truncated"] is True and len(files[1]["patch"]) == 20000
    assert files[2]["patch"] is None

    github.add("/repos/acme/api/compare/main...dev", {"files": [{"filename": "b.py", "patch": "-b", "additions": 0, "deletions": 1}]})
    cmp = client.get("/github/repos/acme/api/compare", params={"base": "main", "head": "dev"}).json()
    assert cmp[0]["filename"] == "b.py" and cmp[0]["deletions"] == 1
