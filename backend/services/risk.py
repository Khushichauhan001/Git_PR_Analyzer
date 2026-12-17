"""Final risk level = CodeBERT prediction combined with the rule-based diff scan.

CodeBERT alone misses obvious issues (e.g. it rates a hardcoded API key as
low risk), so the final severity is the higher of:
  - CodeBERT's label (high_risk -> Critical, medium_risk -> Medium, low_risk -> Safe)
  - the most severe finding of the diff scan (see diff_summary.RULE_SEVERITY)
A change that only touches docs/CSS files and has no findings is Safe.

The raw CodeBERT label and confidence are stored unchanged next to the final
severity, so the model's own accuracy can still be measured.
"""

import json
from dataclasses import dataclass, field

from services.diff_summary import find_security_signals, is_docs_or_style_only

SEVERITY_RANK = {"Safe": 0, "Medium": 1, "Critical": 2}
MODEL_SEVERITY = {"high_risk": "Critical", "medium_risk": "Medium", "low_risk": "Safe"}


@dataclass
class RiskDecision:
    severity: str                 # final: Safe / Medium / Critical
    model_severity: str           # what CodeBERT alone says
    scan_severity: str | None     # most severe scan finding, None if nothing found
    source: str                   # "codebert" | "scan" | "file_types"
    findings: list[dict] = field(default_factory=list)

    def findings_json(self) -> str:
        return json.dumps(self.findings)


def combine_risk(model_label: str, diff: str, filenames: list[str] | None = None) -> RiskDecision:
    model_severity = MODEL_SEVERITY.get(model_label, "Safe")
    findings = find_security_signals(diff)
    found = [{"key": f.key, "text": f.text, "severity": f.severity, "lines": f.lines} for f in findings]

    if found:
        scan_severity = max((f["severity"] for f in found), key=SEVERITY_RANK.__getitem__)
        if SEVERITY_RANK[scan_severity] > SEVERITY_RANK[model_severity]:
            return RiskDecision(scan_severity, model_severity, scan_severity, "scan", found)
        return RiskDecision(model_severity, model_severity, scan_severity, "codebert", found)

    if is_docs_or_style_only(filenames):
        # Docs / stylesheets can't introduce code-level vulnerabilities.
        return RiskDecision("Safe", model_severity, None, "file_types", found)

    return RiskDecision(model_severity, model_severity, None, "codebert", found)
