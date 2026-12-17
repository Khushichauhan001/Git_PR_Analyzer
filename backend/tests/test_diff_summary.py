from services.diff_summary import (
    DOCS_INPUT,
    STYLE_INPUT,
    build_prompt,
    clean_model_output,
    describe_files,
    find_security_signals,
    finalize_explanation,
    is_degenerate,
    plan_explanation,
)


def keys(diff):
    return [f.key for f in find_security_signals(diff)]


def test_auth_removal_detected_and_sent_to_phi2():
    plan = plan_explanation("-router.use(verifyToken)\n router.get('/u', list)\n", ["routes/admin.js"])
    assert plan.mode == "phi2"
    assert plan.model_input == "Removed authentication or authorization checks."


def test_rewritten_auth_header_is_not_a_removal():
    diff = '-    "Authorization": f"token {T}"\n+    headers["Authorization"] = f"Bearer {T}"\n'
    assert "auth_removed" not in keys(diff)


def test_multiple_findings_in_severity_order():
    diff = (
        "+cursor.execute(\"SELECT * FROM users WHERE n = '\" + name + \"'\")\n"
        '+API_KEY = "sk_live_abcdef123456"\n'
        "+el.innerHTML = comment\n"
    )
    assert keys(diff) == ["hardcoded_secret", "raw_sql", "xss"]


def test_comments_are_ignored():
    assert keys("+# password = 'hunter2hunter2'\n+// eval(x)\n") == []


def test_docs_only_change_uses_low_risk_training_phrase():
    plan = plan_explanation("+Impana rocks\n", ["Impana/Impanarocks.txt"])
    assert plan.mode == "phi2" and plan.model_input == DOCS_INPUT


def test_css_only_change_uses_styling_phrase():
    plan = plan_explanation("+.btn { color: blue }\n", ["src/app.css", "README.md"])
    assert plan.mode == "phi2" and plan.model_input == STYLE_INPUT


def test_ordinary_code_without_findings_skips_phi2():
    plan = plan_explanation("+const total = a + b\n", ["src/math.js", "src/App.jsx"])
    assert plan.mode == "scan"
    text, source = finalize_explanation("", plan)
    assert source == "scan"
    assert "No security-sensitive patterns" in text and "2 files (JavaScript)" in text


def test_phi2_risk_claim_on_docs_change_is_rejected():
    plan = plan_explanation("+notes\n", ["notes.txt"])
    text, source = finalize_explanation("This PR introduces raw SQL execution which may increase SQL Injection risk.", plan)
    assert source == "scan" and "No security-sensitive patterns" in text

    ok_text, ok_source = finalize_explanation("This PR modifies documentation only and has no direct security impact.", plan)
    assert ok_source == "phi2" and ok_text.startswith("This PR modifies documentation")


def test_findings_keep_phi2_text_and_list_other_findings():
    plan = plan_explanation('+API_KEY = "sk_live_abcdef123456"\n+eval(user_code)\n', ["app.py"])
    text, source = finalize_explanation("This PR exposes confidential credentials that should not be stored in source code.", plan)
    assert source == "phi2"
    assert "Other findings in this diff: dynamic code execution" in text


def test_degenerate_output_falls_back_to_scan():
    plan = plan_explanation('+API_KEY = "sk_live_abcdef123456"\n', ["app.py"])
    text, source = finalize_explanation("### ###", plan)
    assert source == "scan" and "hardcoded credentials" in text


def test_prompt_and_output_cleanup():
    assert "explain the security implications." in build_prompt("x")
    assert clean_model_output("Removes JWT checks on admin APIs. ### Instruction: more") == "Removes JWT checks on admin APIs."
    assert is_degenerate(clean_model_output("###\n###\n###"))
    assert not is_degenerate("This PR removes authorization checks from admin routes.")


def test_describe_files():
    assert describe_files(["a.py"]) == "1 file (Python)"
    assert describe_files(["a.js", "b.css", "c.md"]) == "3 files (JavaScript, CSS, docs)"


def test_off_topic_model_answer_falls_back_to_scan():
    plan = plan_explanation("+DEBUG = True\n", ["config.py"])
    text, source = finalize_explanation("This PR introduces raw SQL execution which may increase SQL Injection risk.", plan)
    assert source == "scan" and "debug mode enabled" in text
