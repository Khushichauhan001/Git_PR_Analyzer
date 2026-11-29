import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ShieldAlert, AlertTriangle, ShieldCheck } from "lucide-react"
import SeverityBadge from "../components/SeverityBadge"
import { useApp } from "../context/AppContext"
import { displayTitle, repoLabel, targetLabel, timeAgo } from "../utils/analysisHistory"

const card = "bg-[#111827] border border-gray-800 rounded-3xl p-6"

// Risky PRs (Critical + Medium, newest result per PR), grouped by repository.
const Vulnerabilities = () => {
  const { latest, historyLoading } = useApp()
  const [filter, setFilter] = useState("All")

  const risky = useMemo(
    () =>
      latest
        .filter((r) => r.severity !== "Safe" && (filter === "All" || r.severity === filter))
        .sort((a, b) =>
          a.severity === b.severity ? b.confidence - a.confidence : a.severity === "Critical" ? -1 : 1,
        ),
    [latest, filter],
  )

  const grouped = useMemo(() => {
    const groups = {}
    risky.forEach((r) => (groups[repoLabel(r)] ??= []).push(r))
    return Object.entries(groups).sort((a, b) => b[1].length - a[1].length)
  }, [risky])

  const critical = latest.filter((r) => r.severity === "Critical").length
  const medium = latest.filter((r) => r.severity === "Medium").length
  const disputed = latest.filter((r) => r.severity !== "Safe" && r.feedback === "Safe").length

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold">Vulnerabilities</h1>
        <p className="text-gray-400 mt-2">Pull requests and branches the model flagged as risky.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button onClick={() => setFilter(filter === "Critical" ? "All" : "Critical")} className={`${card} text-left ${filter === "Critical" ? "border-red-500" : ""}`}>
          <p className="text-gray-400 text-sm flex items-center gap-2"><ShieldAlert size={16} className="text-red-400" /> Critical</p>
          <p className="text-4xl font-bold text-red-400 mt-2">{critical}</p>
        </button>
        <button onClick={() => setFilter(filter === "Medium" ? "All" : "Medium")} className={`${card} text-left ${filter === "Medium" ? "border-yellow-500" : ""}`}>
          <p className="text-gray-400 text-sm flex items-center gap-2"><AlertTriangle size={16} className="text-yellow-400" /> Medium</p>
          <p className="text-4xl font-bold text-yellow-400 mt-2">{medium}</p>
        </button>
        <div className={card}>
          <p className="text-gray-400 text-sm flex items-center gap-2"><ShieldCheck size={16} className="text-green-400" /> Marked safe by reviewer</p>
          <p className="text-4xl font-bold text-green-400 mt-2">{disputed}</p>
          <p className="text-xs text-gray-500 mt-1">likely false positives</p>
        </div>
      </div>

      {historyLoading && <p className="text-gray-400">Loading...</p>}

      {!historyLoading && risky.length === 0 && (
        <div className={`${card} text-center`}>
          <ShieldCheck size={36} className="mx-auto text-green-400" />
          <p className="text-lg mt-3">No {filter === "All" ? "risky" : filter.toLowerCase()} pull requests found.</p>
          <p className="text-gray-500 mt-1">
            {latest.length === 0 ? (
              <>Nothing analyzed yet. <Link to="/repositories" className="text-blue-400 hover:underline">Pick a repository</Link>.</>
            ) : (
              "Everything analyzed so far is classified Safe."
            )}
          </p>
        </div>
      )}

      {grouped.map(([repo, items]) => (
        <div key={repo} className={card}>
          <div className="flex items-center justify-between mb-4 gap-3">
            <h2 className="text-xl font-bold break-all">{repo}</h2>
            <span className="text-sm text-gray-500 shrink-0">{items.length} flagged</span>
          </div>
          <div className="space-y-3">
            {items.map((r) => (
              <Link
                key={r.analysisId ?? r.id}
                to={r.analysisId ? `/pull-requests/${r.analysisId}` : "#"}
                className={`block p-4 rounded-2xl bg-[#0B0F19] border-l-4 border border-gray-800 hover:border-blue-500/50 ${
                  r.severity === "Critical" ? "border-l-red-500" : "border-l-yellow-500"
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <SeverityBadge risk={r.severity} />
                  <span className="font-semibold break-words">{displayTitle(r)}</span>
                  <span className="text-gray-500 text-sm">{targetLabel(r)}</span>
                  <span className="text-gray-500 text-sm ml-auto">
                    {(r.confidence * 100).toFixed(0)}% • {timeAgo(r.analyzedAt)}
                  </span>
                </div>
                {r.explanation && <p className="text-sm text-gray-400 mt-2 line-clamp-3">{r.explanation}</p>}
                {r.feedback && r.feedback !== r.severity && (
                  <p className="text-xs text-orange-400 mt-2">Reviewer says: actually {r.feedback}</p>
                )}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default Vulnerabilities
