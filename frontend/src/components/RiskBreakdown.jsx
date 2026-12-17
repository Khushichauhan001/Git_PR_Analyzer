import { SEVERITY_COLORS, SEVERITY_SOURCE_TEXT } from "../utils/riskMapping"

// How the final severity was decided: CodeBERT + rule-based diff scan.
const RiskBreakdown = ({ record }) => {
  if (!record.severitySource) return null // analyses saved before combined scoring

  const rows = [
    ["CodeBERT", `${record.modelSeverity} · ${(record.confidence * 100).toFixed(1)}%`, record.modelSeverity],
    ["Diff scan", record.scanSeverity ?? "No findings", record.scanSeverity ?? "Safe"],
  ]

  return (
    <div className="mt-4 space-y-2 text-sm">
      {rows.map(([name, value, severity]) => (
        <div key={name} className="flex justify-between gap-3">
          <span className="text-gray-400">{name}</span>
          <span style={{ color: SEVERITY_COLORS[severity] }}>{value}</span>
        </div>
      ))}
      <p className="text-xs text-gray-500 pt-1">{SEVERITY_SOURCE_TEXT[record.severitySource]}</p>
      {record.scanFindings.length > 0 && (
        <ul className="pt-2 space-y-1 border-t border-gray-800">
          {record.scanFindings.map((f) => (
            <li key={f.key} className="text-xs flex gap-2">
              <span className="w-2 h-2 mt-1 rounded-full shrink-0" style={{ background: SEVERITY_COLORS[f.severity] }} />
              <span className="text-gray-300">{f.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default RiskBreakdown
