import sys

import pytest

import routes.analyze as analyze_module
from services.pr_comment import MARKER
from test_github import github  # noqa: F401  (fixture)

PR = "https://github.com/acme/api/pull/1"
COMMENTS = "/repos/acme/api/issues/1/comments"
SECRET = '+API_KEY = "demo_9f8e7d6c5b4a3210"'


@pytest.fixture
def analysis_id(client, monkeypatch):
    monkeypatch.setattr(analyze_module, "fetch_pr_diff", lambda url, token=None: (SECRET + "\n", ["config.py"]))
    monkeypatch.setattr(sys.modules["services.classifier"], "predict_pr", lambda text: {"label": "low_risk", "confidence": 0.99})
    return client.post("/predict", json={"pr_url": PR}).json()["id"]


def post(client, analysis_id, token="ghp_test"):
    return client.post(f"/history/{analysis_id}/github-comment", headers={"X-GitHub-Token": token} if token else {})


def test_findings_include_matched_lines(client, analysis_id):
    finding = client.get(f"/history/{analysis_id}").json()["scan_findings"][0]
    assert finding["lines"] == [SECRET]


def test_creates_comment_with_report(client, github, analysis_id):
    github.add(COMMENTS, [])
    github.add(COMMENTS, {"html_url": PR + "#issuecomment-9"}, status=201, method="POST")

    res = post(client, analysis_id)
    assert res.json() == {"url": PR + "#issuecomment-9", "updated": False}

    body = github.calls[-1]["json"]["body"]
    assert body.startswith(MARKER) and "RiskAI: Critical risk" in body
    assert "| CodeBERT | Safe (99.0%) |" in body and SECRET in body
    assert github.calls[-1]["headers"]["Authorization"] == "Bearer ghp_test"


def test_updates_existing_comment(client, github, analysis_id):
    github.add(COMMENTS, [{"id": 5, "body": "LGTM"}, {"id": 7, "body": MARKER + " old report"}])
    github.add("/repos/acme/api/issues/comments/7", {"html_url": PR + "#issuecomment-7"}, method="PATCH")

    assert post(client, analysis_id).json()["updated"] is True


def test_comment_errors(client, github, analysis_id):
    assert post(client, analysis_id, token=None).status_code == 401
    github.add(COMMENTS, [])
    github.add(COMMENTS, {"message": "Resource not accessible by personal access token"}, status=403, method="POST")
    res = post(client, analysis_id)
    assert res.status_code == 403 and "Pull requests: write" in res.json()["detail"]
    assert client.post("/history/999/github-comment").status_code == 404
