from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict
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
    explanation: str
    created_at: datetime


def save_analysis(db: Session, pr: dict, classification: dict, explanation: str) -> PRAnalysis:
    """`pr` holds url/owner/repo and either number (PR) or branch/base_branch (branch)."""
    record = PRAnalysis(
        pr_url=pr["url"],
        owner=pr["owner"],
        repo=pr["repo"],
        pr_number=pr.get("number"),
        source=pr.get("source", "pr"),
        branch=pr.get("branch"),
        base_branch=pr.get("base_branch"),
        label=classification["label"],
        severity=map_severity(classification["label"]),
        confidence=classification["confidence"],
        explanation=explanation or "",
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
