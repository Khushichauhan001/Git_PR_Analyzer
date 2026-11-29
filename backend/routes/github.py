from typing import Optional

from fastapi import APIRouter, Depends, Header, Query

from utils.github import (
    GITHUB_TOKEN,
    fetch_branch_diff,
    github_get,
    github_get_paginated,
    parse_repo,
    summarize_files,
)

router = APIRouter(prefix="/github", tags=["github"])


def github_token(x_github_token: Optional[str] = Header(None)) -> Optional[str]:
    """The user's own token from the frontend, if they connected one."""
    return x_github_token.strip() if x_github_token and x_github_token.strip() else None


def _repo_summary(repo):
    return {
        "full_name": repo["full_name"],
        "owner": repo["owner"]["login"],
        "name": repo["name"],
        "description": repo.get("description"),
        "private": repo.get("private", False),
        "default_branch": repo.get("default_branch"),
        "language": repo.get("language"),
        "stars": repo.get("stargazers_count", 0),
        "updated_at": repo.get("updated_at"),
        "html_url": repo.get("html_url"),
    }


@router.get("/status")
def connection_status(token: Optional[str] = Depends(github_token)):
    source = "user" if token else ("server" if GITHUB_TOKEN else "none")

    rate = github_get("/rate_limit", token)["rate"]
    status = {
        "connected": source != "none",
        "source": source,
        "login": None,
        "avatar_url": None,
        "rate_limit": {"limit": rate["limit"], "remaining": rate["remaining"]},
    }

    if source != "none":
        user = github_get("/user", token)
        status["login"] = user["login"]
        status["avatar_url"] = user.get("avatar_url")

    return status


@router.get("/repos")
def list_repos(
    q: Optional[str] = Query(None, description="owner/repo, a GitHub URL, or search keywords"),
    token: Optional[str] = Depends(github_token),
):
    if q and q.strip():
        parsed = parse_repo(q)
        if parsed:
            owner, name = parsed
            return [_repo_summary(github_get(f"/repos/{owner}/{name}", token))]

        results = github_get(
            "/search/repositories", token, {"q": q.strip(), "per_page": 30}
        )
        return [_repo_summary(r) for r in results.get("items", [])]

    # No query: the connected user's own repos (empty when anonymous).
    if not (token or GITHUB_TOKEN):
        return []

    repos = github_get(
        "/user/repos",
        token,
        {"sort": "updated", "per_page": 50, "affiliation": "owner,collaborator,organization_member"},
    )
    return [_repo_summary(r) for r in repos]


@router.get("/repos/{owner}/{repo}")
def get_repo(owner: str, repo: str, token: Optional[str] = Depends(github_token)):
    return _repo_summary(github_get(f"/repos/{owner}/{repo}", token))


@router.get("/repos/{owner}/{repo}/branches")
def list_branches(owner: str, repo: str, token: Optional[str] = Depends(github_token)):
    branches = github_get_paginated(f"/repos/{owner}/{repo}/branches", token, max_items=500)
    return [
        {"name": b["name"], "protected": b.get("protected", False), "sha": b["commit"]["sha"]}
        for b in branches
    ]


@router.get("/repos/{owner}/{repo}/pulls")
def list_pulls(
    owner: str,
    repo: str,
    state: str = Query("open", pattern="^(open|closed|all)$"),
    branch: Optional[str] = Query(None, description="Only PRs from or into this branch"),
    token: Optional[str] = Depends(github_token),
):
    pulls = github_get_paginated(
        f"/repos/{owner}/{repo}/pulls",
        token,
        {"state": state, "sort": "updated", "direction": "desc"},
        max_items=200,
    )

    if branch:
        pulls = [p for p in pulls if branch in (p["head"]["ref"], p["base"]["ref"])]

    return [
        {
            "number": p["number"],
            "title": p["title"],
            "state": "merged" if p.get("merged_at") else p["state"],
            "draft": p.get("draft", False),
            "author": p["user"]["login"] if p.get("user") else None,
            "head": p["head"]["ref"],
            "base": p["base"]["ref"],
            "html_url": p["html_url"],
            "created_at": p["created_at"],
            "updated_at": p["updated_at"],
        }
        for p in pulls
    ]



@router.get("/repos/{owner}/{repo}/pulls/{number}/files")
def pull_files(owner: str, repo: str, number: int, token: Optional[str] = Depends(github_token)):
    files = github_get_paginated(f"/repos/{owner}/{repo}/pulls/{number}/files", token, max_items=3000)
    return summarize_files(files)


@router.get("/repos/{owner}/{repo}/compare")
def compare_files(
    owner: str,
    repo: str,
    base: str = Query(...),
    head: str = Query(...),
    token: Optional[str] = Depends(github_token),
):
    return summarize_files(fetch_branch_diff(owner, repo, base, head, token)["files"])
