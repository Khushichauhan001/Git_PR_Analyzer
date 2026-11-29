import { Link } from "react-router-dom"
import { GitBranch, GitPullRequest, MessageSquareCheck } from "lucide-react"
import SeverityBadge from "./SeverityBadge"
import { displayTitle, repoLabel, targetLabel, timeAgo } from "../utils/analysisHistory"

const BAR = {
  Critical: "bg-gradient-to-r from-red-500 to-pink-500",
  Medium: "bg-gradient-to-r from-yellow-500 to-orange-400",
  Safe: "bg-gradient-to-r from-green-500 to-emerald-400",
}

const Stat = ({ label, children }) => (
  <div>
    <p className="text-gray-500 text-sm mb-1">{label}</p>
    <div className="text-lg font-semibold">{children}</div>
  </div>
)

// Card for one saved analysis (record shape from utils/analysisHistory.fromApi).
const PRCard = ({ pr, runCount = 1 }) => {
  const confidence = Math.round(pr.confidence * 100)

  return (
    <div
      className="
        bg-[#111827]
        border border-gray-800
        rounded-2xl
        p-4 sm:p-5
        hover:border-blue-500/40
        hover:shadow-[0_0_25px_rgba(59,130,246,0.08)]
        transition-all duration-300
      "
    >
      {/* TOP */}
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-blue-400 font-medium text-sm flex items-center gap-1">
              {pr.source === "branch" ? <GitBranch size={14} /> : <GitPullRequest size={14} />}
              {pr.source === "branch" ? "Branch" : targetLabel(pr)}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold break-words">{displayTitle(pr)}</h2>
          </div>

          <div className="flex items-center gap-3 mt-3 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-[#1F2937] text-gray-300 text-sm">
              {repoLabel(pr)}
            </span>
            {pr.source === "branch" && (
              <span className="text-gray-500 text-sm">{pr.branch} → {pr.baseBranch}</span>
            )}
            <span className="text-gray-500 text-sm">analyzed {timeAgo(pr.analyzedAt)}</span>
            {runCount > 1 && <span className="text-gray-500 text-sm">• {runCount} runs</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pr.feedback && (
            <span
              title={`Reviewer says: ${pr.feedback}`}
              className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${
                pr.feedback === pr.severity
                  ? "border-green-500/50 text-green-400"
                  : "border-orange-500/50 text-orange-400"
              }`}
            >
              <MessageSquareCheck size={12} />
              {pr.feedback === pr.severity ? "Confirmed" : `Actually ${pr.feedback}`}
            </span>
          )}
          <SeverityBadge risk={pr.severity} />
        </div>
      </div>

      {/* INFO */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <Stat label="Author">{pr.author ?? "—"}</Stat>
        <Stat label="Files Changed">{pr.filesChanged ?? "—"}</Stat>
        <Stat label="Lines">
          {pr.additions != null ? (
            <>
              <span className="text-green-400">+{pr.additions}</span>{" "}
              <span className="text-red-400">−{pr.deletions}</span>
            </>
          ) : (
            "—"
          )}
        </Stat>
        <Stat label="AI Confidence">
          <span className="text-blue-400">{confidence}%</span>
        </Stat>
      </div>

      {/* CONFIDENCE BAR */}
      <div className="mb-4">
        <div className="w-full h-2.5 bg-[#1F2937] rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${BAR[pr.severity]}`} style={{ width: `${confidence}%` }} />
        </div>
      </div>

      {/* EXPLANATION PREVIEW */}
      {pr.explanation && (
        <p className="text-sm text-gray-400 line-clamp-2 mb-4">{pr.explanation}</p>
      )}

      {/* ACTIONS */}
      <div className="flex items-center gap-3 flex-wrap">
        {pr.analysisId && (
          <Link
            to={`/pull-requests/${pr.analysisId}`}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-medium transition-all"
          >
            View Analysis
          </Link>
        )}
        <a
          href={pr.url}
          target="_blank"
          rel="noreferrer"
          className="px-4 py-2 rounded-xl bg-[#1F2937] hover:bg-[#374151] text-sm transition-all"
        >
          Open on GitHub
        </a>
      </div>
    </div>
  )
}

export default PRCard
