// Maps backend CodeBERT labels to the severity names used across the UI.
export const RISK_MAP = {
  high_risk: "Critical",
  medium_risk: "Medium",
  low_risk: "Safe",
}

export const SEVERITIES = ["Critical", "Medium", "Safe"]

export const SEVERITY_COLORS = {
  Critical: "#ef4444",
  Medium: "#facc15",
  Safe: "#22c55e",
}

export const mapRisk = (label) => RISK_MAP[label] ?? "Safe"

// Why the final severity was chosen (backend services/risk.py -> severity_source).
export const SEVERITY_SOURCE_TEXT = {
  scan: "Raised by the diff scan",
  codebert: "CodeBERT prediction",
  file_types: "Docs / styling only",
}

// Map of exact diff line ("+code" / "-code") -> the scan finding that flagged it.
export const flaggedLines = (findings) =>
  new Map(findings.flatMap((f) => (f.lines ?? []).map((line) => [line, f])))
