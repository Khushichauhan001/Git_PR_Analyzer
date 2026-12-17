#!/usr/bin/env bash
# Builds a small Flask app repo with one branch per demo scenario for RiskAI.
# Usage: demo/create_demo_repo.sh [target-dir]   (default: ../riskai-demo-app)
# Then push it to GitHub (see demo/README.md) and open one PR per branch.
set -euo pipefail

TARGET="${1:-$(dirname "$0")/../../riskai-demo-app}"
[ -e "$TARGET" ] && { echo "Target already exists: $TARGET" >&2; exit 1; }
mkdir -p "$TARGET/static" "$TARGET/templates" && cd "$TARGET"
git init -q -b main

# ---------------------------------------------------------------- base app (main)
cat > app.py <<'EOF'
import sqlite3

from flask import Flask, jsonify, render_template, request
from flask_login import LoginManager, login_required

import config

app = Flask(__name__)
app.config.from_object(config)
login_manager = LoginManager(app)


def get_db():
    return sqlite3.connect(config.DATABASE_PATH)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/users/search")
def search_users():
    name = request.args.get("name", "")
    rows = get_db().execute("SELECT id, name FROM users WHERE name = ?", (name,)).fetchall()
    return jsonify(rows)


@app.route("/admin/users/<int:user_id>", methods=["DELETE"])
@login_required
def delete_user(user_id):
    get_db().execute("DELETE FROM users WHERE id = ?", (user_id,))
    return "", 204


if __name__ == "__main__":
    app.run()
EOF

cat > config.py <<'EOF'
import os

DATABASE_PATH = os.getenv("DATABASE_PATH", "app.db")
PAYMENT_API_KEY = os.getenv("PAYMENT_API_KEY")
DEBUG = False
EOF

cat > static/search.js <<'EOF'
const input = document.getElementById("search")
const preview = document.getElementById("preview")

input.addEventListener("input", () => {
  preview.textContent = `Results for ${input.value}`
})
EOF

cat > static/style.css <<'EOF'
.btn {
  padding: 8px 16px;
  background: #2563eb;
  color: #ffffff;
  border-radius: 6px;
}
EOF

cat > templates/index.html <<'EOF'
<!doctype html>
<link rel="stylesheet" href="/static/style.css">
<input id="search" placeholder="Search users">
<p id="preview"></p>
<button class="btn">Search</button>
<script src="/static/search.js"></script>
EOF

printf '# Shop API\n\nSmall Flask service used to demo RiskAI.\n' > README.md
printf 'flask\nflask-login\n' > requirements.txt
git add -A && git commit -qm "Initial Flask app"

# ---------------------------------------------------------------- one branch per scenario
scenario() {  # scenario <branch> <commit message> ; the edit runs between the two git calls
  git checkout -q -b "$1" main
  "$3"
  git commit -qam "$2"
  echo "  created $1"
}

secret()   { sed -i 's/^PAYMENT_API_KEY = .*/PAYMENT_API_KEY = "demo_9f8e7d6c5b4a3210"/' config.py; }
sql()      { sed -i "s/\"SELECT id, name FROM users WHERE name = ?\", (name,)/\"SELECT id, name FROM users WHERE name = '\" + name + \"'\"/" app.py; }
no_auth()  { sed -i '/^@login_required$/d' app.py; }
xss()      { sed -i 's/preview.textContent = `Results for ${input.value}`/preview.innerHTML = "Results for " + input.value/' static/search.js; }
debug()    { sed -i 's/^DEBUG = False/DEBUG = True/' config.py; }
docs()     { printf '\n## Setup\n\n1. pip install -r requirements.txt\n2. flask run\n' >> README.md; }
styling()  { sed -i "s/#2563eb/#7c3aed/; s/radius: 6px/radius: 12px/" static/style.css; }

scenario feature/payment-config  "Add payment provider configuration" secret
scenario feature/user-search     "Simplify user search query"         sql
scenario refactor/admin-routes   "Clean up admin route decorators"    no_auth
scenario feature/search-preview  "Show live search preview"           xss
scenario chore/local-debug       "Enable debug mode for local testing" debug
scenario docs/setup-guide        "Add setup instructions to README"   docs
scenario style/button-theme      "Update button theme colors"         styling
git checkout -q main

echo "Demo repo ready at $(pwd)"
