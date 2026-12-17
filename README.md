# RiskAI: GitHub Pull Request Risk Analyzer

![CI](https://github.com/Khushichauhan001/Git_PR_Analyzer/actions/workflows/ci.yml/badge.svg)

RiskAI connects to any GitHub repository, analyzes a pull request (or a whole branch) and tells you **how risky it is to merge**, **why**, and **which exact lines** caused it. It can then post that report as a comment on the PR.

It combines three signals:

| Component | What it does |
|---|---|
| **CodeBERT** (fine-tuned, 3 classes) | Predicts `low_risk` / `medium_risk` / `high_risk` from the diff |
| **Rule-based diff scan** | Detects known patterns in changed lines: removed auth, hardcoded secrets, SQL injection, XSS, shell/eval, disabled TLS, open CORS, debug mode, file uploads |
| **Phi-2 + LoRA** (fine-tuned) | Writes a human-readable security explanation |

---

## Features

- **Connect GitHub** with a personal access token: browse or search repos, switch branches, list PRs.
- **Analyze a PR or a branch** against its base. Every run is stored in PostgreSQL, with re-analysis history.
- **Combined risk decision**: the final severity is the higher of CodeBERT and the diff scan. Docs/CSS-only changes are Safe. Both raw signals stay visible.
- **Risky-line highlighting**: the diff viewer marks the lines that triggered each finding.
- **Post to GitHub**: publishes the report as a PR comment, updating its own previous comment instead of adding duplicates.
- **Dashboard, Analytics, Vulnerabilities**: severity trends, per-repo breakdown, confidence distribution, and model accuracy from reviewer feedback (confusion matrix).
- **CI**: backend tests (against a real PostgreSQL) plus frontend lint and build on every push.

## How a PR is analyzed

```text
GitHub PR / branch ──► fetch diff (GitHub REST API)
                           │
         ┌─────────────────┼────────────────────┐
         ▼                 ▼                    ▼
     CodeBERT        Diff scan (rules)      Phi-2 + LoRA
   risk label +     findings + exact       explanation (only for
    confidence       matched lines          inputs it was trained on)
         └────────┬────────┘                    │
                  ▼                             │
   Final severity = max(CodeBERT, scan)         │
   docs/CSS only → Safe                         │
                  └──────────────┬──────────────┘
                                 ▼
                 PostgreSQL ──► React dashboard ──► optional PR comment
```

### Why combine a model with rules?

During testing, CodeBERT rated a hardcoded API key as **low risk (99%)** and never predicted `high_risk`. Its training data was imbalanced. Rather than hide this, RiskAI:

1. takes the higher of the model's severity and the rule-based scan's severity (the approach production security tools use),
2. stores CodeBERT's raw label and confidence separately, so model accuracy can still be measured,
3. uses Phi-2 only where its fine-tuning data applies (it learned around 56 distinct answers, mostly security risks). Its answer must match the detected finding's topic; otherwise a factual scan-based explanation is shown. The UI labels which source wrote each explanation.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Axios, Recharts, React Router |
| Backend | FastAPI, SQLAlchemy 2, Alembic, psycopg 3 |
| ML | PyTorch, Hugging Face Transformers, PEFT (LoRA) |
| Data | PostgreSQL 17 (Docker) |
| Quality | pytest, ESLint, GitHub Actions |

## Getting started

**Requirements:** Python 3.12, Node 20, Docker.

```bash
# 1. Database
docker compose up -d                         # PostgreSQL on localhost:5433

# 2. Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                         # optional: GITHUB_TOKEN fallback
uvicorn app:app --reload                     # http://127.0.0.1:8000

# 3. Frontend
cd frontend
npm install
npm run dev                                  # http://localhost:5173
```

Database migrations run automatically on startup. The models load in the background; `GET /` reports `"models_ready": true` once they are loaded.

> **Model weights** (`*.safetensors`, `*.bin`) are not committed. Place the fine-tuned CodeBERT model in `backend/models/my_codebert_model/` and the Phi-2 LoRA adapter in `backend/models/phi2-pr-explainer/`.

**GitHub token:** click *Connect GitHub* in the app and paste a fine-grained token. Read access is enough for analysis; *Pull requests: write* is needed for *Post to GitHub*.

## Tests

```bash
cd backend && pip install -r requirements-dev.txt && pytest -q
cd frontend && npm run lint && npm run build
```

Backend tests stub the ML models, so they run in seconds without a GPU, against a separate `riskai_test` database.

## Demo repository

`demo/create_demo_repo.sh` builds a small Flask app with 7 branches whose correct result is known in advance: hardcoded secret, SQL injection, removed auth and XSS (Critical), debug mode (Medium), README and CSS (Safe). See [demo/README.md](demo/README.md).

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/predict` | Analyze a PR URL |
| `POST` | `/predict/branch` | Analyze a branch against a base |
| `GET` | `/history`, `/history/{id}` | Stored analyses |
| `PUT` | `/history/{id}/feedback` | Reviewer's correct severity |
| `POST` | `/history/{id}/github-comment` | Post or update the report on the PR |
| `GET` | `/github/repos`, `/branches`, `/pulls`, `/compare` | GitHub browsing |

Interactive docs: http://127.0.0.1:8000/docs

## Project structure

```text
backend/
  app.py                 FastAPI app, startup (migrations, background model loading)
  routes/                analyze, history, github endpoints
  services/              classifier (CodeBERT), explanation (Phi-2), diff_summary (scan),
                         risk (combined severity), pr_comment, history
  db/, migrations/       SQLAlchemy models and Alembic migrations
  utils/github.py        GitHub REST client
  tests/                 pytest suite
frontend/src/
  pages/                 Dashboard, Repositories, PullRequests, PRDetails, Vulnerabilities, Analytics
  components/            UI components (FileDiff, RiskBreakdown, GitHub workspace, ...)
  context/, hooks/, utils/, api/
instruction_model/       Phi-2 fine-tuning dataset, notebooks and adapters
demo/                    Demo repository generator
.github/workflows/ci.yml
```

## Limitations and next steps

- Retrain CodeBERT and Phi-2 on a larger, balanced dataset of real PRs; reviewer feedback collected in the app can serve as new labels.
- Analyze PRs automatically through a GitHub webhook or GitHub App.
- Deploy with GPU inference (Phi-2 needs a GPU for fast responses).
- Add user accounts so several people can share one instance.

## Author

**Khushi Chauhan**: Full Stack Developer | AI/ML Enthusiast
