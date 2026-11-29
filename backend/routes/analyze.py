import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from services.explanation import generate_explanation
from services.classifier import predict_pr
from services.history import AnalysisOut, map_severity, save_analysis
from utils.github import fetch_branch_diff, fetch_pr_files, github_get, parse_pr_url, parse_repo
from routes.github import github_token
from db.database import get_db

logger = logging.getLogger(__name__)

router = APIRouter()


class PRRequest(BaseModel):
    pr_url: str


class BranchRequest(BaseModel):
    repo: str                       # "owner/repo" or a GitHub repo URL
    branch: str                     # branch to analyze
    base: Optional[str] = None      # compare against this; defaults to the repo's default branch


def run_and_save(db: Session, target: dict, code: str) -> dict:
    """Run CodeBERT + Phi-2 on a diff and save the result to history."""

    if not code.strip():
        raise HTTPException(status_code=422, detail="No code changes found to analyze.")

    print("STEP 2")

    classification = predict_pr(code)

    print("STEP 3")

    explanation = generate_explanation(code)

    print("STEP 4")

    result = {
        "label": classification["label"],
        "confidence": classification["confidence"],
        "explanation": explanation
    }

    # Persist the run. If the database is down, still return the prediction
    # rather than throwing away a slow model inference.
    try:
        record = save_analysis(db, target, classification, explanation)
        return {
            **result,
            **AnalysisOut.model_validate(record).model_dump(mode="json"),
            "saved": True,
        }
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Failed to save analysis for %s", target["url"])
        return {
            **result,
            "pr_url": target["url"],
            "owner": target["owner"],
            "repo": target["repo"],
            "pr_number": target.get("number"),
            "source": target.get("source", "pr"),
            "branch": target.get("branch"),
            "base_branch": target.get("base_branch"),
            "severity": map_severity(classification["label"]),
            "saved": False,
        }


@router.post("/predict")
# def analyze_pr(data: PRRequest):

#     pr_code = fetch_pr_files(data.pr_url)

#     classification = predict_pr(pr_code)

#     explanation = generate_explanation(pr_code)

#     return {
#         "label": classification["label"],
#         "confidence": classification["confidence"],
#         "explanation": explanation
#     }









def analyze_pr(
    data: PRRequest,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(github_token),
):

    pr = parse_pr_url(data.pr_url)

    if pr is None:
        raise HTTPException(
            status_code=400,
            detail="Invalid GitHub PR URL. Expected https://github.com/<owner>/<repo>/pull/<number>",
        )

    print("STEP 1")

    pr_code = fetch_pr_files(pr["url"], token)

    return run_and_save(db, {**pr, "source": "pr"}, pr_code)


@router.post("/predict/branch")
def analyze_branch(
    data: BranchRequest,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(github_token),
):

    parsed = parse_repo(data.repo)

    if parsed is None:
        raise HTTPException(status_code=400, detail="Invalid repository. Use owner/repo or a GitHub URL.")

    owner, repo = parsed
    base = data.base or github_get(f"/repos/{owner}/{repo}", token)["default_branch"]

    if base == data.branch:
        raise HTTPException(
            status_code=422,
            detail=f"'{data.branch}' is the base branch. Pick a different branch or base to compare.",
        )

    print("STEP 1")

    compare = fetch_branch_diff(owner, repo, base, data.branch, token)

    target = {
        "url": compare["url"],
        "owner": owner,
        "repo": repo,
        "source": "branch",
        "branch": data.branch,
        "base_branch": base,
    }

    return run_and_save(db, target, compare["diff"])
