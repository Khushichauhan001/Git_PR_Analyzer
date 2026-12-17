from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from db.database import Base


def _utcnow():
    return datetime.now(timezone.utc)


class PRAnalysis(Base):
    """One row per analysis run. Re-analyzing a PR adds a new row, so history is kept.

    source = "pr"     -> a pull request (pr_number set, pr_url is the PR link)
    source = "branch" -> a branch compared to a base branch (pr_url is the compare link)
    """

    __tablename__ = "pr_analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    pr_url: Mapped[str] = mapped_column(String(500), index=True)
    owner: Mapped[str] = mapped_column(String(255))
    repo: Mapped[str] = mapped_column(String(255))
    pr_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    source: Mapped[str] = mapped_column(String(16), default="pr", server_default="pr", index=True)
    branch: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    base_branch: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    label: Mapped[str] = mapped_column(String(32))          # low_risk / medium_risk / high_risk
    severity: Mapped[str] = mapped_column(String(16), index=True)  # final: Safe / Medium / Critical
    confidence: Mapped[float] = mapped_column(Float)              # CodeBERT confidence in `label`

    # How the final severity was decided (services/risk.py). Null for old rows.
    model_severity: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)   # CodeBERT alone
    scan_severity: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)    # diff scan alone
    severity_source: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # codebert / scan / file_types
    scan_findings: Mapped[Optional[str]] = mapped_column(Text, nullable=True)          # JSON list
    explanation: Mapped[str] = mapped_column(Text, default="")
    # "phi2" = fine-tuned Phi-2, "scan" = written from the automated diff scan
    explanation_source: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)

    # PR / branch metadata captured at analysis time
    title: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    author: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    files_changed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    additions: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    deletions: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # Reviewer feedback: the severity a human says is correct (for FP/FN tracking)
    feedback: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    feedback_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )
