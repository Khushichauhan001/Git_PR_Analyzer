from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from db.database import get_db
from routes.github import github_token
from services.pr_comment import publish_comment
import utils.github as gh
from services.history import (
    AnalysisOut,
    FeedbackIn,
    delete_analysis,
    get_analysis,
    list_analyses,
    set_feedback,
)

router = APIRouter(prefix="/history", tags=["history"])


@router.get("", response_model=list[AnalysisOut])
def read_history(
    limit: int = Query(100, ge=1, le=5000),
    latest_only: bool = Query(True, description="Only the newest analysis per PR"),
    pr_url: Optional[str] = Query(None, description="Filter by normalized PR URL"),
    db: Session = Depends(get_db),
):
    return list_analyses(db, limit=limit, latest_only=latest_only, pr_url=pr_url)


@router.get("/{analysis_id}", response_model=AnalysisOut)
def read_analysis(analysis_id: int, db: Session = Depends(get_db)):
    record = get_analysis(db, analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return record


@router.delete("/{analysis_id}", status_code=204)
def remove_analysis(analysis_id: int, db: Session = Depends(get_db)):
    if not delete_analysis(db, analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found")
    return Response(status_code=204)


@router.post("/{analysis_id}/github-comment")
def post_github_comment(
    analysis_id: int,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(github_token),
):
    """Post (or update) this analysis as a comment on its GitHub pull request."""
    record = get_analysis(db, analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    if record.source != "pr":
        raise HTTPException(status_code=422, detail="Only pull request analyses can be posted to GitHub.")
    if not (token or gh.GITHUB_TOKEN):
        raise HTTPException(status_code=401, detail="Connect GitHub with a token to post comments.")
    try:
        return publish_comment(AnalysisOut.model_validate(record), token)
    except gh.GitHubError as exc:
        if exc.status_code in (403, 404):
            exc.message = "Your GitHub token can't comment on this PR. It needs 'Pull requests: write' access to the repo."
        raise


@router.put("/{analysis_id}/feedback", response_model=AnalysisOut)
def update_feedback(analysis_id: int, data: FeedbackIn, db: Session = Depends(get_db)):
    record = set_feedback(db, analysis_id, data.actual_severity)
    if record is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return record
