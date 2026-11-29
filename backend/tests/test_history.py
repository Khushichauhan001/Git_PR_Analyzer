from sqlalchemy.exc import OperationalError

import routes.analyze as analyze_module

PR = "https://github.com/acme/api/pull/42"


def predict(client, url=PR, label=None, monkeypatch=None):
    if label and monkeypatch:
        import services.classifier as classifier  # the test stub module
        monkeypatch.setattr(classifier, "predict_pr", lambda text: {"label": label, "confidence": 0.75})
    return client.post("/predict", json={"pr_url": url})


def test_predict_keeps_original_fields_and_saves(client):
    res = predict(client, url=PR + "/files")
    assert res.status_code == 200
    body = res.json()

    # Original contract unchanged
    assert body["label"] == "high_risk"
    assert body["confidence"] == 0.9312
    assert body["explanation"] == "Auth check removed."

    # New persisted fields
    assert body["saved"] is True
    assert body["id"] > 0
    assert body["pr_url"] == PR  # normalized (no /files)
    assert body["owner"] == "acme" and body["repo"] == "api" and body["pr_number"] == 42
    assert body["severity"] == "Critical"
    assert body["created_at"]
    assert body["title"] == "Remove auth check" and body["files_changed"] == 2
    assert body["feedback"] is None


def test_invalid_url_returns_400(client):
    res = client.post("/predict", json={"pr_url": "https://example.com/nope"})
    assert res.status_code == 400


def test_history_latest_only_and_full(client, monkeypatch):
    predict(client)  # high_risk
    predict(client, label="medium_risk", monkeypatch=monkeypatch)  # re-analysis of same PR
    predict(client, url="https://github.com/acme/web/pull/7", label="low_risk", monkeypatch=monkeypatch)

    latest = client.get("/history").json()
    assert [r["pr_url"] for r in latest] == ["https://github.com/acme/web/pull/7", PR]
    assert latest[0]["severity"] == "Safe"
    assert latest[1]["severity"] == "Medium"  # newest run for PR 42 wins

    full = client.get("/history", params={"latest_only": False}).json()
    assert len(full) == 3

    runs = client.get("/history", params={"latest_only": False, "pr_url": PR}).json()
    assert [r["severity"] for r in runs] == ["Medium", "Critical"]


def test_get_and_delete_analysis(client):
    analysis_id = predict(client).json()["id"]

    assert client.get(f"/history/{analysis_id}").json()["pr_number"] == 42
    assert client.delete(f"/history/{analysis_id}").status_code == 204
    assert client.get(f"/history/{analysis_id}").status_code == 404
    assert client.delete(f"/history/{analysis_id}").status_code == 404


def test_predict_still_returns_result_when_db_save_fails(client, monkeypatch):
    def boom(*args, **kwargs):
        raise OperationalError("insert", {}, Exception("db down"))

    monkeypatch.setattr(analyze_module, "save_analysis", boom)
    res = predict(client)
    assert res.status_code == 200
    body = res.json()
    assert body["saved"] is False
    assert body["label"] == "high_risk"
    assert body["severity"] == "Critical"
    assert "id" not in body


def test_feedback_set_and_clear(client):
    analysis_id = predict(client).json()["id"]

    res = client.put(f"/history/{analysis_id}/feedback", json={"actual_severity": "Safe"})
    assert res.status_code == 200
    assert res.json()["feedback"] == "Safe" and res.json()["feedback_at"]
    assert client.get(f"/history/{analysis_id}").json()["feedback"] == "Safe"

    cleared = client.put(f"/history/{analysis_id}/feedback", json={"actual_severity": None}).json()
    assert cleared["feedback"] is None and cleared["feedback_at"] is None

    assert client.put(f"/history/{analysis_id}/feedback", json={"actual_severity": "Bogus"}).status_code == 422
    assert client.put("/history/99999/feedback", json={"actual_severity": "Safe"}).status_code == 404


def test_explanation_source_is_saved(client, monkeypatch):
    import services.explanation as explanation  # the test stub module

    assert predict(client).json()["explanation_source"] == "phi2"  # plain string -> Phi-2

    monkeypatch.setattr(explanation, "generate_explanation", lambda text, title=None, filenames=None: ("From scan.", "scan"))
    body = predict(client, url="https://github.com/acme/web/pull/1").json()
    assert body["explanation"] == "From scan." and body["explanation_source"] == "scan"
    assert client.get(f"/history/{body['id']}").json()["explanation_source"] == "scan"
