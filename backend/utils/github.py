import re
import os
from urllib.parse import quote

import requests
from dotenv import load_dotenv

load_dotenv()

# Server-side fallback token. A user's own token (sent by the frontend in the
# X-GitHub-Token header) takes precedence; with neither, requests are anonymous
# (public repos only, 60 requests/hour).
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

GITHUB_API = "https://api.github.com"
REQUEST_TIMEOUT = 20

PR_URL_PATTERN = re.compile(r"github\.com/([^/\s]+)/([^/\s]+)/pull/(\d+)", re.IGNORECASE)
REPO_PATTERN = re.compile(
    r"^(?:https?://)?(?:www\.)?(?:github\.com/)?([A-Za-z0-9-]+)/([A-Za-z0-9._-]+?)(?:\.git)?(?:/.*)?$"
)


class GitHubError(Exception):
    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def parse_pr_url(pr_url):
    """Return {owner, repo, number, url} for a GitHub PR URL, or None if it isn't one."""
    match = PR_URL_PATTERN.search(pr_url.strip())
    if not match:
        return None
    owner, repo, number = match.groups()
    return {
        "owner": owner,
        "repo": repo,
        "number": int(number),
        "url": f"https://github.com/{owner}/{repo}/pull/{number}",
    }


def parse_repo(value):
    """'owner/repo' or any github.com repo URL -> (owner, repo), else None."""
    match = REPO_PATTERN.match(value.strip())
    if not match:
        return None
    return match.group(1), match.group(2)


def _headers(token=None):
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "RiskAI-PR-Analyzer",
    }
    active = token or GITHUB_TOKEN
    if active:
        headers["Authorization"] = f"Bearer {active}"
    return headers


def github_get(path, token=None, params=None):
    try:
        response = requests.get(
            GITHUB_API + path,
            headers=_headers(token),
            params=params,
            timeout=REQUEST_TIMEOUT,
        )
    except requests.RequestException as exc:
        raise GitHubError(502, f"Could not reach GitHub: {exc}") from exc

    if response.ok:
        return response.json()

    try:
        message = response.json().get("message", "")
    except ValueError:
        message = response.text[:200]

    if response.status_code == 401:
        raise GitHubError(401, "GitHub token is invalid or expired. Connect GitHub with a new token.")
    if response.status_code in (403, 429) and response.headers.get("X-RateLimit-Remaining") == "0":
        raise GitHubError(429, "GitHub API rate limit reached. Connect a GitHub token or try again later.")
    if response.status_code == 404:
        raise GitHubError(404, "Not found on GitHub, or your token has no access to it.")
    if 400 <= response.status_code < 500:
        raise GitHubError(response.status_code, message or "GitHub rejected the request.")
    raise GitHubError(502, f"GitHub error {response.status_code}: {message}")


def github_get_paginated(path, token=None, params=None, max_items=300):
    items = []
    page = 1
    while len(items) < max_items:
        batch = github_get(path, token, {**(params or {}), "per_page": 100, "page": page})
        items.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    return items[:max_items]


def patches_to_text(files):
    return "".join(f["patch"] + "\n" for f in files if f.get("patch"))


def extract_pr_details(pr_url):

    parts = pr_url.split("/")

    owner = parts[3]
    repo = parts[4]
    pull_number = parts[6]

    return owner, repo, pull_number


def fetch_pr_files(pr_url, token=None):
    """Concatenated patches of every file in the PR (GitHub caps this at 3000 files)."""

    owner, repo, pull_number = extract_pr_details(pr_url)

    files = github_get_paginated(
        f"/repos/{owner}/{repo}/pulls/{pull_number}/files",
        token,
        max_items=3000,
    )

    return patches_to_text(files)


def fetch_branch_diff(owner, repo, base, head, token=None):
    """Changes on `head` that aren't on `base` (same as GitHub's compare view)."""

    data = github_get(
        f"/repos/{owner}/{repo}/compare/{quote(base, safe='/')}...{quote(head, safe='/')}",
        token,
    )
    files = data.get("files", [])

    return {
        "diff": patches_to_text(files),
        "files_changed": len(files),
        "ahead_by": data.get("ahead_by", 0),
        "url": f"https://github.com/{owner}/{repo}/compare/{base}...{head}",
    }
