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
