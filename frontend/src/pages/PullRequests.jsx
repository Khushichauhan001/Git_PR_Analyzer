import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Search } from "lucide-react"
import PRCard from "../components/PRCard"
import AnalyzeModal from "../components/AnalyzeModal"
import { useApp } from "../context/AppContext"
import { displayTitle, repoLabel } from "../utils/analysisHistory"
import { SEVERITIES } from "../utils/riskMapping"

const chip = (active) =>
  `px-3 py-1.5 rounded-full text-sm border transition-all ${
    active ? "border-blue-500 bg-blue-500/10 text-blue-300" : "border-gray-700 text-gray-400 hover:border-gray-500"
  }`

const PullRequests = () => {
  const { latest, runs, historyLoading, historyError, historyWaiting } = useApp()
  const [openModal, setOpenModal] = useState(false)

  const [search, setSearch] = useState("")
  const [severity, setSeverity] = useState("All")
  const [repo, setRepo] = useState("All")
  const [type, setType] = useState("All")
  const [sort, setSort] = useState("newest")

  const runCounts = useMemo(() => {
    const counts = {}
    runs.forEach((r) => (counts[r.id] = (counts[r.id] ?? 0) + 1))
    return counts
  }, [runs])

  const repos = useMemo(() => [...new Set(latest.map(repoLabel))].sort(), [latest])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = latest.filter(
      (r) =>
        (severity === "All" || r.severity === severity) &&
        (repo === "All" || repoLabel(r) === repo) &&
        (type === "All" || r.source === type) &&
        (!q ||
          `${displayTitle(r)} ${repoLabel(r)} ${r.author ?? ""} ${r.number ?? ""} ${r.branch ?? ""}`
            .toLowerCase()
            .includes(q)),
    )
    if (sort === "risk") {
      const rank = { Critical: 0, Medium: 1, Safe: 2 }
      return [...list].sort((a, b) => rank[a.severity] - rank[b.severity] || b.confidence - a.confidence)
    }
    if (sort === "confidence") return [...list].sort((a, b) => a.confidence - b.confidence)
    return list
  }, [latest, search, severity, repo, type, sort])

  const counts = useMemo(() => {
    const c = { All: latest.length }
    SEVERITIES.forEach((s) => (c[s] = latest.filter((r) => r.severity === s).length))
    return c
  }, [latest])

  return (
    <div className="max-w-7xl mx-auto">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold">Pull Requests</h1>
          <p className="text-gray-400 mt-2">Every analyzed pull request and branch, newest result per PR.</p>
        </div>

        <button
          onClick={() => setOpenModal(true)}
          className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-2xl font-medium transition-all shrink-0"
        >
          Analyze New PR
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[#111827] border border-gray-800 rounded-2xl p-4 mb-6 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex items-center gap-2 flex-1 bg-[#0B0F19] border border-gray-700 rounded-xl px-3">
            <Search size={18} className="text-gray-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, repo, author, PR number or branch"
              className="bg-transparent outline-none py-2.5 w-full"
            />
          </div>
          <select value={repo} onChange={(e) => setRepo(e.target.value)} className="bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2.5">
            <option value="All">All repositories</option>
            {repos.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} className="bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2.5">
            <option value="All">PRs and branches</option>
            <option value="pr">Pull requests</option>
            <option value="branch">Branches</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2.5">
            <option value="newest">Newest first</option>
            <option value="risk">Highest risk first</option>
            <option value="confidence">Lowest confidence first</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {["All", ...SEVERITIES].map((s) => (
            <button key={s} onClick={() => setSeverity(s)} className={chip(severity === s)}>
              {s} <span className="text-gray-500">({counts[s]})</span>
            </button>
          ))}
        </div>
      </div>

      {historyError && (
        <p className={`${historyWaiting ? "text-yellow-400" : "text-red-400"} mb-4`}>{historyError}</p>
      )}
      {historyLoading && <p className="text-gray-400">Loading analyses...</p>}

      {!historyLoading && latest.length === 0 && (
        <div className="bg-[#111827] border border-gray-800 rounded-2xl p-10 text-center">
          <p className="text-gray-300 text-lg">No pull requests analyzed yet.</p>
          <p className="text-gray-500 mt-2">
            Use <span className="text-gray-300">Analyze New PR</span> or{" "}
            <Link to="/repositories" className="text-blue-400 hover:underline">pick a repository</Link>.
          </p>
        </div>
      )}

      {latest.length > 0 && filtered.length === 0 && (
        <p className="text-gray-400">No analyses match these filters.</p>
      )}

      {/* Cards */}
      <div className="grid grid-cols-1 gap-5">
        {filtered.map((pr) => (
          <PRCard key={pr.analysisId ?? pr.id} pr={pr} runCount={runCounts[pr.id]} />
        ))}
      </div>

      <AnalyzeModal open={openModal} onClose={() => setOpenModal(false)} />
    </div>
  )
}

export default PullRequests
