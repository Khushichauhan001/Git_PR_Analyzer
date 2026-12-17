import { useState } from "react"
import { Link } from "react-router-dom"
import SeverityBadge from "../SeverityBadge"
import { SEVERITY_SOURCE_TEXT } from "../../utils/riskMapping"

// Compact result for one analysis (record shape from utils/analysisHistory.fromApi).
const AnalysisResult = ({ record }) => {
  const [open, setOpen] = useState(false)

  return (
    <div className="mt-3 rounded-xl bg-[#111827] border border-gray-800 p-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SeverityBadge risk={record.severity} />
        <span className="text-gray-400">
          CodeBERT {(record.confidence * 100).toFixed(1)}%
          {record.severitySource && ` · ${SEVERITY_SOURCE_TEXT[record.severitySource]}`}
        </span>
        {!record.saved && (
          <span className="text-yellow-400">Not saved to history</span>
        )}
        <div className="flex items-center gap-4 ml-auto">
          {record.explanation && (
            <button
              onClick={() => setOpen((o) => !o)}
              className="text-blue-400 hover:underline"
            >
              {open ? "Hide explanation" : "Show explanation"}
            </button>
          )}
          {record.analysisId && (
            <Link to={`/pull-requests/${record.analysisId}`} className="text-blue-400 hover:underline">
              View details
            </Link>
          )}
        </div>
      </div>

      {open && (
        <p className="mt-3 text-sm text-gray-300 whitespace-pre-wrap">
          {record.explanation}
        </p>
      )}
    </div>
  )
}

export default AnalysisResult
