import sys

import pytest

import routes.analyze as analyze_module
from services.risk import combine_risk

SECRET = '+API_KEY = "demo_9f8e7d6c5b4a3210"\n'
SQL = '+cursor.execute("SELECT * FROM users WHERE id = " + user_id)\n'
AUTH = "-@login_required\n def admin():\n"
XSS = "+el.innerHTML = params.get('q')\n"
CORS = '+app.add_middleware(CORSMiddleware, allow_origins=["*"])\n'
PLAIN = "+const total = items.length\n"


@pytest.mark.parametrize(
    "label, diff, files, severity, source",
    [
        ("low_risk", SECRET, ["config.py"], "Critical", "scan"),      # model misses it -> scan raises
        ("medium_risk", SQL, ["db.py"], "Critical", "scan"),
        ("medium_risk", AUTH, ["views.py"], "Critical", "scan"),
        ("low_risk", XSS, ["app.js"], "Critical", "scan"),
        ("low_risk", CORS, ["main.py"], "Medium", "scan"),
        ("high_risk", CORS, ["main.py"], "Critical", "codebert"),     # model already higher
        ("medium_risk", "+Install with pip.\n", ["README.md"], "Safe", "file_types"),
        ("medium_risk", "+.btn { color: red; }\n", ["style.css"], "Safe", "file_types"),
        ("medium_risk", PLAIN, ["app.js"], "Medium", "codebert"),     # nothing found -> model decides
    ],
)
def test_combine_risk(label, diff, files, severity, source):
    risk = combine_risk(label, diff, files)
    assert (risk.severity, risk.source) == (severity, source)
    assert risk.model_severity == {"low_risk": "Safe", "medium_risk": "Medium", "high_risk": "Critical"}[label]


def test_combine_risk_reports_every_finding():
    risk = combine_risk("low_risk", SECRET + SQL + CORS, ["app.py"])
    assert [f["key"] for f in risk.findings] == ["hardcoded_secret", "raw_sql", "cors_any"]
    assert risk.scan_severity == "Critical"


def test_predict_saves_combined_risk(client, monkeypatch):
    monkeypatch.setattr(analyze_module, "fetch_pr_diff", lambda url, token=None: (SECRET, ["config.py"]))
    monkeypatch.setattr(sys.modules["services.classifier"], "predict_pr", lambda text: {"label": "low_risk", "confidence": 0.99})

    body = client.post("/predict", json={"pr_url": "https://github.com/acme/api/pull/1"}).json()
    assert body["label"] == "low_risk" and body["confidence"] == 0.99   # raw CodeBERT output kept
    assert body["severity"] == "Critical" and body["model_severity"] == "Safe"
    assert body["severity_source"] == "scan"
    assert body["scan_findings"][0]["key"] == "hardcoded_secret"

    saved = client.get(f"/history/{body['id']}").json()
    assert saved["severity"] == "Critical" and saved["scan_findings"] == body["scan_findings"]
