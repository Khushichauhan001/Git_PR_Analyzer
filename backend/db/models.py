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
    severity: Mapped[str] = mapped_column(String(16), index=True)  # Safe / Medium / Critical
    confidence: Mapped[float] = mapped_column(Float)
    explanation: Mapped[str] = mapped_column(Text, default="")

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )
