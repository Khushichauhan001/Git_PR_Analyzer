# RiskAI demo repository

`create_demo_repo.sh` builds a small Flask app (`riskai-demo-app`) with one branch per scenario.
Each branch is a known case, so the analyzer's result can be checked against the expected one.

| Branch | Change | Expected severity |
|---|---|---|
| `feature/payment-config` | Hardcoded payment API key | Critical |
| `feature/user-search` | SQL built by string concatenation | Critical |
| `refactor/admin-routes` | `@login_required` removed from an admin route | Critical |
| `feature/search-preview` | `innerHTML` with user input (XSS) | Critical |
| `chore/local-debug` | `DEBUG = True` | Medium |
| `docs/setup-guide` | README only | Safe |
| `style/button-theme` | CSS only | Safe |

## Setup

```bash
demo/create_demo_repo.sh                 # creates ../riskai-demo-app
```

1. Create an empty GitHub repo named `riskai-demo-app` (no README).
2. Push every branch:
   ```bash
   cd ../riskai-demo-app
   git remote add origin https://github.com/<your-username>/riskai-demo-app.git
   git push -u origin --all
   ```
3. On GitHub, open one pull request per branch into `main`.

## Before the demo

- `docker compose up -d`, then start the backend about 10 minutes early so the models are loaded (`GET /` shows `"models_ready": true`).
- Connect a valid GitHub token in the app.
- Analyze the PRs once beforehand so the Dashboard and Analytics pages already have data.
