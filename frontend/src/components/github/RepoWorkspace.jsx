import { useState } from "react"
import { GitBranch, Lock, ExternalLink, LoaderCircle, RefreshCw } from "lucide-react"
import api, { errorMessage } from "../../api/client"
import useApiGet from "../../hooks/useApiGet"
import { fromApi } from "../../utils/analysisHistory"
import AnalysisResult from "./AnalysisResult"
import { useApp } from "../../context/AppContext"

const STATE_COLORS = {
  open: "text-green-400",
  merged: "text-purple-400",
  closed: "text-gray-400",
}

const selectClass =
  "bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 outline-none focus:border-blue-500 max-w-full"

const RepoWorkspace = ({ repo, token }) => {
  const base = `/github/repos/${repo.owner}/${repo.name}`
  const { addRun } = useApp()

  const [branch, setBranch] = useState("")
  const [compareBase, setCompareBase] = useState(repo.default_branch)
  const [prState, setPrState] = useState("open")

  // Per-target analysis state: { [key]: { loading, error, record } }
  const [analyses, setAnalyses] = useState({})

  const branches = useApiGet(`${base}/branches`, {}, token)
  const pulls = useApiGet(
    `${base}/pulls`,
    branch ? { state: prState, branch } : { state: prState },
    token,
  )

  const runAnalysis = async (key, request) => {
    setAnalyses((a) => ({ ...a, [key]: { loading: true } }))
    try {
      const res = await request()
      const record = fromApi(res.data)
      addRun(record)
      setAnalyses((a) => ({ ...a, [key]: { record } }))
    } catch (err) {
      setAnalyses((a) => ({ ...a, [key]: { error: errorMessage(err) } }))
    }
  }

  const analyzePR = (pr) =>
    runAnalysis(`pr-${pr.number}`, () => api.post("/predict", { pr_url: pr.html_url }))

  const branchKey = `branch-${branch}-${compareBase}`
  const analyzeBranch = () =>
    runAnalysis(branchKey, () =>
      api.post("/predict/branch", {
        repo: repo.full_name,
        branch,
        base: compareBase,
      }),
    )

  const branchState = analyses[branchKey]
  const branchNames = branches.data?.map((b) => b.name) ?? []

  return (
    <div className="space-y-6">
      {/* Repo header */}
      <div className="bg-[#111827] border border-gray-800 rounded-3xl p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold break-all">{repo.full_name}</h2>
          {repo.private && (
            <span className="flex items-center gap-1 text-xs text-yellow-400 border border-yellow-500/50 rounded-full px-2 py-0.5">
              <Lock size={12} /> Private
            </span>
          )}
          <a
            href={repo.html_url}
            target="_blank"
            rel="noreferrer"
            className="text-gray-400 hover:text-blue-400"
          >
            <ExternalLink size={18} />
          </a>
        </div>
        {repo.description && <p className="text-gray-400 mt-2">{repo.description}</p>}

        {/* Branch controls */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm text-gray-400 mb-2">Branch</label>
            {branches.loading ? (
              <p className="text-gray-400 flex items-center gap-2">
                <LoaderCircle size={16} className="animate-spin" /> Loading branches...
              </p>
            ) : branches.error ? (
              <p className="text-red-400 text-sm">{branches.error}</p>
            ) : (
              <select value={branch} onChange={(e) => setBranch(e.target.value)} className={selectClass}>
                <option value="">All branches</option>
                {branchNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                    {name === repo.default_branch ? " (default)" : ""}
                  </option>
                ))}
              </select>
            )}
            <p className="text-xs text-gray-500 mt-2">
              {branchNames.length > 0 && `${branchNames.length} branches. `}
              Pick a branch to filter its pull requests or analyze its changes.
            </p>
          </div>

          <div className="bg-[#0B0F19] border border-gray-800 rounded-2xl p-4">
            <p className="font-semibold flex items-center gap-2">
              <GitBranch size={18} className="text-blue-400" /> Analyze branch changes
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
              <span className="px-3 py-2 rounded-xl border border-gray-700 max-w-full truncate">
                {branch || "select a branch"}
              </span>
              <span className="text-gray-400">compared to</span>
              <select
                value={compareBase}
                onChange={(e) => setCompareBase(e.target.value)}
                className={selectClass}
              >
                {(branchNames.length ? branchNames : [repo.default_branch]).map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <button
                onClick={analyzeBranch}
                disabled={!branch || branch === compareBase || branchState?.loading}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl disabled:opacity-50"
              >
                {branchState?.loading && <LoaderCircle size={16} className="animate-spin" />}
                {branchState?.loading ? "Analyzing..." : "Analyze"}
              </button>
            </div>
            {branch && branch === compareBase && (
              <p className="text-xs text-gray-500 mt-2">Choose a different base branch to compare.</p>
            )}
            {branchState?.loading && (
              <p className="text-xs text-gray-500 mt-2">The AI models can take a minute on large diffs.</p>
            )}
            {branchState?.error && <p className="text-red-400 text-sm mt-2">{branchState.error}</p>}
            {branchState?.record && <AnalysisResult record={branchState.record} />}
          </div>
        </div>
      </div>

      {/* Pull requests */}
      <div className="bg-[#111827] border border-gray-800 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-xl font-bold">
            Pull Requests
            {branch && <span className="text-gray-400 font-normal"> on {branch}</span>}
          </h2>
          <div className="flex items-center gap-2">
            <select value={prState} onChange={(e) => setPrState(e.target.value)} className={selectClass}>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="all">All</option>
            </select>
            <button
              onClick={pulls.reload}
              title="Refresh"
              className="p-2 rounded-xl border border-gray-700 hover:border-blue-500"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </div>

        {pulls.loading && (
          <p className="text-gray-400 flex items-center gap-2">
            <LoaderCircle size={18} className="animate-spin" /> Loading pull requests...
          </p>
        )}
        {pulls.error && <p className="text-red-400">{pulls.error}</p>}
        {pulls.data?.length === 0 && (
          <p className="text-gray-400">
            No {prState === "all" ? "" : prState} pull requests{branch ? ` on ${branch}` : ""}.
          </p>
        )}

        <div className="space-y-3">
          {pulls.data?.map((pr) => {
            const state = analyses[`pr-${pr.number}`]
            return (
              <div key={pr.number} className="p-4 rounded-2xl bg-[#0B0F19] border border-gray-800">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <a
                      href={pr.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold hover:text-blue-400 break-words"
                    >
                      <span className="text-gray-500">#{pr.number}</span> {pr.title}
                    </a>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mt-1">
                      <span className={STATE_COLORS[pr.state]}>
                        {pr.draft ? "draft" : pr.state}
                      </span>
                      {pr.author && <span>by {pr.author}</span>}
                      <span className="flex items-center gap-1 break-all">
                        <GitBranch size={12} /> {pr.head} → {pr.base}
                      </span>
                      <span>updated {new Date(pr.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => analyzePR(pr)}
                    disabled={state?.loading}
                    className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl disabled:opacity-50 shrink-0"
                  >
                    {state?.loading && <LoaderCircle size={16} className="animate-spin" />}
                    {state?.loading ? "Analyzing..." : state?.record ? "Re-analyze" : "Analyze"}
                  </button>
                </div>

                {state?.error && <p className="text-red-400 text-sm mt-2">{state.error}</p>}
                {state?.record && <AnalysisResult record={state.record} />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default RepoWorkspace
