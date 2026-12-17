"""Turn a raw PR diff into a short natural-language summary.

The Phi-2 explainer was fine-tuned on one-sentence change descriptions such as
"Removed JWT authentication middleware from admin routes." (max ~80 chars), not
on raw diffs. Feeding it thousands of diff tokens makes it degenerate (e.g. it
repeats "###"). This module finds security-relevant patterns in the changed
lines and produces sentences in the same style as the training inputs.
"""

import re
from dataclasses import dataclass, field

# (key, which lines to scan, regex, sentence for the model, short finding text)
# Ordered roughly by severity: the first match becomes the model input.
RULES = [
    ("auth_removed", "-",
     r"(verify_?token|jwt|login_required|authenticat|is_?authenticated|authoriz|permission|requires?_?role|passport\.|auth_?middleware|@auth|check_?auth)",
     "Removed authentication or authorization checks.",
     "authentication/authorization checks removed"),
    ("hardcoded_secret", "+",
     r"(api[_-]?key|secret|passw(or)?d|private[_-]?key|access[_-]?token|auth[_-]?token)\s*[:=]\s*['\"][^'\"\s]{6,}['\"]",
     "Added hardcoded credentials or secrets.",
     "hardcoded credentials/secrets added"),
    ("raw_sql", "+",
     r"(select\s.+\sfrom|insert\s+into|update\s+\w+\s+set|delete\s+from).*(\+\s*\w|%s|\{|\$\{|\.format\(|f['\"])|(f['\"]|\$\{).*(select\s.+\sfrom|insert\s+into|delete\s+from)",
     "Added raw SQL query built from user input.",
     "SQL built by string concatenation (possible injection)"),
    ("code_exec", "+",
     r"\b(eval|exec)\s*\(|shell\s*=\s*True|os\.system\(|child_process|subprocess\.(call|run|Popen)\(.*shell|new Function\(",
     "Added dynamic code execution or shell commands.",
     "dynamic code execution / shell commands"),
    ("xss", "+",
     r"innerHTML\s*=|dangerouslySetInnerHTML|v-html|\|\s*safe\b|document\.write\(|mark_safe\(|Markup\(",
     "Rendered unescaped user input in HTML.",
     "unescaped HTML rendering (possible XSS)"),
    ("tls_disabled", "+",
     r"verify\s*=\s*False|rejectUnauthorized\s*:\s*false|InsecureSkipVerify\s*:\s*true|CERT_NONE",
     "Disabled TLS certificate verification.",
     "TLS certificate verification disabled"),
    ("validation_removed", "-",
     r"(validat|sanitiz|escape\(|bleach\.|xss|csrf)",
     "Removed input validation or sanitization.",
     "input validation/sanitization removed"),
    ("cors_any", "+",
     r"allow_origins\s*=\s*\[\s*['\"]\*['\"]|Access-Control-Allow-Origin['\"]?\s*[:,]\s*['\"]\*|origin\s*:\s*['\"]\*['\"]|cors\(\s*\)",
     "Allowed cross-origin requests from any origin.",
     "CORS open to any origin"),
    ("weak_crypto", "+",
     r"\b(md5|sha1)\s*\(|hashlib\.(md5|sha1)|createHash\(['\"](md5|sha1)|\bDES\b|Math\.random\(\).*(token|password|secret)",
     "Used weak hashing or insecure randomness.",
     "weak hashing / insecure randomness"),
    ("debug_on", "+",
     r"DEBUG\s*=\s*True|debug\s*:\s*true|app\.run\(.*debug\s*=\s*True",
     "Enabled debug mode in application settings.",
     "debug mode enabled"),
    ("file_upload", "+",
     r"multer|UploadFile|FileField|request\.files|upload_to=|enctype=['\"]multipart",
     "Added file upload handling.",
     "file upload handling added"),
]

COMPILED = [(k, side, re.compile(rx, re.IGNORECASE), sentence, finding) for k, side, rx, sentence, finding in RULES]

# Minimum severity each finding implies for the final risk level.
RULE_SEVERITY = {
    "auth_removed": "Critical",
    "hardcoded_secret": "Critical",
    "raw_sql": "Critical",
    "code_exec": "Critical",
    "xss": "Critical",
    "tls_disabled": "Medium",
    "validation_removed": "Medium",
    "cors_any": "Medium",
    "weak_crypto": "Medium",
    "debug_on": "Medium",
    "file_upload": "Medium",
}


@dataclass
class Finding:
    key: str
    sentence: str
    text: str
    lines: list[str] = field(default_factory=list)  # matched diff lines, e.g. "+API_KEY = '...'"

    @property
    def severity(self) -> str:
        return RULE_SEVERITY.get(self.key, "Medium")


def _changed_lines(diff: str):
    """Yield (side, line) for added (+) and removed (-) lines, skipping headers."""
    for raw in diff.splitlines():
        if raw.startswith(("+++", "---", "@@")):
            continue
        if raw.startswith("+"):
            yield "+", raw[1:]
        elif raw.startswith("-"):
            yield "-", raw[1:]


def _is_code(line: str) -> bool:
    # Ignore blank and comment-only lines; they rarely change behaviour.
    stripped = line.strip()
    return bool(stripped) and not stripped.startswith(("#", "//", "*", "/*"))


MAX_LINES_PER_FINDING = 10


def find_security_signals(diff: str, max_findings: int = len(RULES)) -> list[Finding]:
    lines = [(side, line) for side, line in _changed_lines(diff) if _is_code(line)]
    findings = []

    for key, side, regex, sentence, text in COMPILED:
        matched = [side + line for s, line in lines if s == side and regex.search(line)]
        if not matched:
            continue
        if side == "-":
            # A "removal" only counts if it isn't replaced by an equivalent
            # added line (e.g. an auth header rewritten in a refactor).
            readded = sum(1 for s, line in lines if s == "+" and regex.search(line))
            if readded >= len(matched):
                continue
        findings.append(Finding(key, sentence, text, matched[:MAX_LINES_PER_FINDING]))
        if len(findings) >= max_findings:
            break

    return findings


DOC_EXTENSIONS = (".md", ".txt", ".rst", ".adoc")
DOC_NAMES = ("license", "changelog", "readme", "contributing", "authors", "notice")
STYLE_EXTENSIONS = (".css", ".scss", ".sass", ".less")

LANGUAGES = {
    ".py": "Python", ".js": "JavaScript", ".jsx": "JavaScript", ".ts": "TypeScript", ".tsx": "TypeScript",
    ".java": "Java", ".go": "Go", ".rb": "Ruby", ".php": "PHP", ".cs": "C#", ".c": "C", ".cpp": "C++",
    ".rs": "Rust", ".kt": "Kotlin", ".swift": "Swift", ".html": "HTML", ".vue": "Vue", ".sql": "SQL",
    ".css": "CSS", ".scss": "CSS", ".json": "config", ".yml": "config", ".yaml": "config", ".toml": "config",
    ".ini": "config", ".env": "config", ".md": "docs", ".txt": "text", ".rst": "docs", ".sh": "shell",
}

# In-distribution inputs taken from the low-risk part of the Phi-2 training set.
DOCS_INPUT = "Updated README documentation."
STYLE_INPUT = "Updated button styling and CSS colors."

RISK_WORDS = re.compile(
    r"sql|inject|xss|cross site|script|credential|secret|upload|authoriz|authentic|privileg|unauthori|attack|malicious|expos",
    re.IGNORECASE,
)


def is_docs_or_style_only(filenames: list[str] | None) -> bool:
    return bool(filenames) and all(_is_doc(f) or _is_style(f) for f in filenames)


def _is_doc(name: str) -> bool:
    lower = name.lower()
    base = lower.rsplit("/", 1)[-1]
    return lower.endswith(DOC_EXTENSIONS) or lower.startswith("docs/") or base.split(".")[0] in DOC_NAMES


def _is_style(name: str) -> bool:
    return name.lower().endswith(STYLE_EXTENSIONS)


def describe_files(filenames: list[str]) -> str:
    if not filenames:
        return "the changed files"
    kinds = []
    for name in filenames:
        ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name.rsplit("/", 1)[-1] else ""
        kind = LANGUAGES.get(ext, "other")
        if kind not in kinds:
            kinds.append(kind)
    count = len(filenames)
    return f"{count} file{'s' if count != 1 else ''} ({', '.join(kinds[:4])})"


@dataclass
class ExplanationPlan:
    mode: str                 # "phi2" -> ask the model; "scan" -> no model call
    model_input: str          # one short sentence for Phi-2 (mode == "phi2")
    findings: list
    scan_text: str            # factual explanation from the diff scan


def plan_explanation(diff: str, filenames: list[str] | None = None) -> ExplanationPlan:
    """Decide how to explain a PR.

    The fine-tuned Phi-2 only knows ~56 memorised answers, ~97% of them about a
    security risk, so it is only asked when its input resembles the training
    data: a detected risk pattern, or a docs/CSS-only change. Anything else gets
    a factual explanation from the diff scan instead of a hallucinated risk.
    (PR titles are not used: the model maps unfamiliar titles to a memorised
    risk sentence, e.g. "raw SQL" for "Add notes.txt".)
    """
    findings = find_security_signals(diff)
    filenames = filenames or []
    scan_text = (
        "No security-sensitive patterns (auth removal, raw SQL, secrets, XSS, shell/eval, "
        f"disabled TLS, open CORS, file uploads) were found in the changed lines of {describe_files(filenames)}. "
        "Review the logic changes manually if this PR touches sensitive areas."
    )

    if findings:
        return ExplanationPlan("phi2", findings[0].sentence, findings, scan_text)
    if filenames and all(_is_doc(f) for f in filenames):
        return ExplanationPlan("phi2", DOCS_INPUT, findings, scan_text)
    if filenames and all(_is_doc(f) or _is_style(f) for f in filenames):
        return ExplanationPlan("phi2", STYLE_INPUT, findings, scan_text)
    return ExplanationPlan("scan", "", findings, scan_text)


# ---------------------------------------------------------------------------
# Prompt + output handling for the Phi-2 explainer (pure functions, testable
# without loading the model).

# Same instruction and template the adapter was fine-tuned with.
INSTRUCTION = "Analyze this GitHub pull request and explain the security implications."


def build_prompt(summary: str) -> str:
    return f"""
### Instruction:
{INSTRUCTION}

### Input:
{summary}

### Response:
"""


def clean_model_output(text: str) -> str:
    """Keep only the answer: drop anything after the next '###' section or EOS."""
    text = text.split("### Response:")[-1]
    text = re.split(r"###|<\|endoftext\|>|\n\s*\n\s*(Instruction|Input|Response)\s*:", text)[0]
    text = re.sub(r"\s+", " ", text).strip()
    # Drop a trailing half sentence if the token limit cut it off.
    if text and text[-1] not in ".!?" and "." in text:
        text = text[: text.rfind(".") + 1]
    return text


def is_degenerate(text: str) -> bool:
    words = re.findall(r"[A-Za-z]{2,}", text)
    if len(words) < 4:
        return True
    # Mostly the same word over and over.
    return len(set(w.lower() for w in words)) / len(words) < 0.3


# Words Phi-2's answer must contain to be accepted for a finding. Findings it
# was not trained on (debug mode, CORS, TLS, ...) always use the scan text.
TOPIC_WORDS = {
    key: re.compile(rx, re.IGNORECASE)
    for key, rx in {
        "auth_removed": r"authoriz|authentic|privileg|access control",
        "hardcoded_secret": r"credential|secret|password|key",
        "raw_sql": r"sql|inject",
        "xss": r"xss|cross site|script",
        "code_exec": r"execut|command|code",
        "file_upload": r"upload",
    }.items()
}


def finalize_explanation(model_text: str, plan: ExplanationPlan) -> tuple[str, str]:
    """Return (explanation, source) where source is "phi2" or "scan"."""
    if plan.mode != "phi2":
        return plan.scan_text, "scan"

    if plan.findings:
        topic = TOPIC_WORDS.get(plan.findings[0].key)
        if is_degenerate(model_text) or not (topic and topic.search(model_text)):
            text, source = f"This PR may introduce security risk: {plan.findings[0].text}.", "scan"
        else:
            text, source = model_text, "phi2"
        others = [f.text for f in plan.findings[1:]]
        if others:
            text += "\n\nOther findings in this diff: " + "; ".join(others) + "."
        return text, source

    # Docs/CSS-only change: reject a risk claim the diff scan doesn't support.
    if is_degenerate(model_text) or RISK_WORDS.search(model_text):
        return plan.scan_text, "scan"
    return model_text, "phi2"
