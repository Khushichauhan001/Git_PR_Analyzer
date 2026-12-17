import json
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db.models import PRAnalysis

RISK_MAP = {
    "high_risk": "Critical",
    "medium_risk": "Medium",
    "low_risk": "Safe",
}


def map_severity(label: str) -> str:
    return RISK_MAP.get(label, "Safe")


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pr_url: str
    owner: str
    repo: str
    pr_number: Optional[int]
    source: str
    branch: Optional[str]
    base_branch: Optional[str]
    label: str
    severity: str
    confidence: float
    model_severity: Optional[str] = None
    scan_severity: Optional[str] = None
    severity_source: Optional[str] = None
    scan_findings: list[dict] = []
    explanation: str
    explanation_source: Optional[str] = None
    title: Optional[str] = None
    author: Optional[str] = None
    files_changed: Optional[int] = None
    additions: Optional[int] = None
    deletions: Optional[int] = None
    feedback: Optional[str] = None
    feedback_at: Optional[datetime] = None
    created_at: datetime

    @field_validator("scan_findings", mode="before")
    @classmethod
    def _parse_findings(cls, value):
        if not value:
            return []
        return json.loads(value) if isinstance(value, str) else value


class FeedbackIn(BaseModel):
    # The correct severity according to a reviewer; null clears feedback.
    actual_severity: Optional[Literal["Critical", "Medium", "Safe"]] = None


def save_analysis(db: Session, pr: dict, classification: dict, explanation: str, risk=None) -> PRAnalysis:
    """`pr` holds url/owner/repo and either number (PR) or branch/base_branch (branch).

    `risk` is a services.risk.RiskDecision; without it the severity is CodeBERT's.
    """
    record = PRAnalysis(
        pr_url=pr["url"],
        owner=pr["owner"],
        repo=pr["repo"],
        pr_number=pr.get("number"),
        source=pr.get("source", "pr"),
        branch=pr.get("branch"),
        base_branch=pr.get("base_branch"),
        title=pr.get("title"),
        author=pr.get("author"),
        files_changed=pr.get("files_changed"),
        additions=pr.get("additions"),
        deletions=pr.get("deletions"),
        label=classification["label"],
        severity=risk.severity if risk else map_severity(classification["label"]),
        confidence=classification["confidence"],
        model_severity=risk.model_severity if risk else map_severity(classification["label"]),
        scan_severity=risk.scan_severity if risk else None,
        severity_source=risk.source if risk else None,
        scan_findings=risk.findings_json() if risk else None,
        explanation=explanation or "",
        explanation_source=pr.get("explanation_source"),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_analyses(
    db: Session,
    limit: int = 100,
    latest_only: bool = True,
    pr_url: Optional[str] = None,
) -> list[PRAnalysis]:
    query = select(PRAnalysis)

    if pr_url:
        query = query.where(PRAnalysis.pr_url == pr_url)

    if latest_only:
        # Newest run per PR (ids are increasing, so max(id) is the latest run).
        latest_ids = select(func.max(PRAnalysis.id)).group_by(PRAnalysis.pr_url)
        query = query.where(PRAnalysis.id.in_(latest_ids))

    query = query.order_by(PRAnalysis.created_at.desc(), PRAnalysis.id.desc()).limit(limit)
    return list(db.scalars(query))


def get_analysis(db: Session, analysis_id: int) -> Optional[PRAnalysis]:
    return db.get(PRAnalysis, analysis_id)


def delete_analysis(db: Session, analysis_id: int) -> bool:
    record = db.get(PRAnalysis, analysis_id)
    if record is None:
        return False
    db.delete(record)
    db.commit()
    return True


def set_feedback(db: Session, analysis_id: int, actual_severity: Optional[str]) -> Optional[PRAnalysis]:
    record = db.get(PRAnalysis, analysis_id)
    if record is None:
        return None
    record.feedback = actual_severity
    record.feedback_at = datetime.now(timezone.utc) if actual_severity else None
    db.commit()
    db.refresh(record)
    return record
