import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitPullRequest,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  ChevronDown,
  ChevronRight,
} from "lucide-react"
import api, { errorMessage } from "../api/client"
import useApiGet from "../hooks/useApiGet"
import SeverityBadge from "../components/SeverityBadge"
import RiskBreakdown from "../components/RiskBreakdown"
import { useApp } from "../context/AppContext"
import { displayTitle, fromApi, repoLabel, targetLabel, timeAgo } from "../utils/analysisHistory"
import { SEVERITIES, SEVERITY_COLORS } from "../utils/riskMapping"

const card = "bg-[#111827] border border-gray-800 rounded-3xl p-6"

const lineColor = (line) =>
  line.startsWith("+") ? "text-green-400 bg-green-500/5"
  : line.startsWith("-") ? "text-red-400 bg-red-500/5"
  : line.startsWith("@@") ? "text-blue-400"
  : "text-gray-400"

const FileDiff = ({ file }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-gray-800 rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-[#0B0F19] hover:bg-[#0f1424] text-left"
      >
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="font-mono text-sm break-all flex-1">{file.filename}</span>
        <span className="text-xs text-gray-500">{file.status}</span>
        <span className="text-xs text-green-400">+{file.additions}</span>
        <span className="text-xs text-red-400">−{file.deletions}</span>
      </button>
      {open && (
        <div className="overflow-x-auto bg-[#0B0F19] border-t border-gray-800">
          {file.patch ? (
            <pre className="text-xs font-mono p-3 min-w-fit">
              {file.patch.split("\n").map((line, i) => (
                <div key={i} className={`px-2 whitespace-pre ${lineColor(line)}`}>{line || " "}</div>
              ))}
              {file.patch_truncated && <div className="px-2 text-gray-500">… diff truncated</div>}
            </pre>
          ) : (
            <p className="p-4 text-sm text-gray-500">No text diff (binary or too large).</p>
          )}
        </div>
      )}
    </div>
  )
}

const PRDetails = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { token, runs, addRun, updateRun, removeRun } = useApp()

  const fetched = useApiGet(`/history/${id}`, {}, null)
  const [override, setOverride] = useState(null)
  const record = override?.analysisId === Number(id) ? override : fetched.data ? fromApi(fetched.data) : null

  const [busy, setBusy] = useState("")
  const [actionError, setActionError] = useState("")

  const filesUrl = !record
    ? null
    : record.source === "branch"
    ? `/github/repos/${record.owner}/${record.repo}/compare`
    : `/github/repos/${record.owner}/${record.repo}/pulls/${record.number}/files`
  const files = useApiGet(
    filesUrl,
    record?.source === "branch" ? { base: record.baseBranch, head: record.branch } : {},
    token,
  )

  if (fetched.loading) {
    return (
      <p className="text-gray-400 flex items-center gap-2">
        <LoaderCircle size={18} className="animate-spin" /> Loading analysis...
      </p>
    )
  }

  if (fetched.error || !record) {
    return (
      <div className={card}>
        <p className="text-red-400 font-semibold">Analysis not found</p>
        <p className="text-gray-400 mt-1">{fetched.error}</p>
        <Link to="/pull-requests" className="inline-block mt-4 text-blue-400 hover:underline">← Back to pull requests</Link>
      </div>
    )
  }

  const otherRuns = runs.filter((r) => r.id === record.id && r.analysisId)

  const run = async (name, fn) => {
    setBusy(name)
    setActionError("")
    try {
      await fn()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusy("")
    }
  }

  const sendFeedback = (actual) =>
    run("feedback", async () => {
      const res = await api.put(`/history/${record.analysisId}/feedback`, { actual_severity: actual })
      const updated = fromApi(res.data)
      setOverride(updated)
      updateRun(updated)
    })

  const reanalyze = () =>
    run("reanalyze", async () => {
      const res =
        record.source === "branch"
          ? await api.post("/predict/branch", {
              repo: `${record.owner}/${record.repo}`,
              branch: record.branch,
              base: record.baseBranch,
            })
          : await api.post("/predict", { pr_url: record.url })
      const fresh = fromApi(res.data)
      addRun(fresh)
      if (fresh.analysisId) navigate(`/pull-requests/${fresh.analysisId}`)
    })

  const remove = () => {
    if (!window.confirm("Delete this analysis from history?")) return
    run("delete", async () => {
      await api.delete(`/history/${record.analysisId}`)
      removeRun(record.analysisId)
      navigate("/pull-requests")
    })
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <Link to="/pull-requests" className="inline-flex items-center gap-2 text-gray-400 hover:text-blue-400">
        <ArrowLeft size={18} /> Pull requests
      </Link>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <span className="text-blue-400 font-semibold flex items-center gap-1">
              {record.source === "branch" ? <GitBranch size={18} /> : <GitPullRequest size={18} />}
              {record.source === "branch" ? "Branch analysis" : targetLabel(record)}
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold break-words">{displayTitle(record)}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-gray-400 text-sm">
            <Link
              to={`/repositories/${record.owner}/${record.repo}`}
              className="bg-[#1F2937] px-3 py-1 rounded-full hover:text-blue-300"
            >
              {repoLabel(record)}
            </Link>
            {record.source === "branch" && (
              <span className="flex items-center gap-2"><GitBranch size={16} /> {record.branch} → {record.baseBranch}</span>
            )}
            <span>analyzed {timeAgo(record.analyzedAt)} ({new Date(record.analyzedAt).toLocaleString()})</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a href={record.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1F2937] hover:bg-[#374151]">
            <ExternalLink size={16} /> GitHub
          </a>
          <button onClick={reanalyze} disabled={!!busy} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
            {busy === "reanalyze" ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            {busy === "reanalyze" ? "Analyzing..." : "Re-analyze"}
          </button>
          <button onClick={remove} disabled={!!busy} title="Delete analysis" className="p-2.5 rounded-xl border border-gray-700 hover:border-red-500 hover:text-red-400 disabled:opacity-50">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {actionError && <p className="text-red-400">{actionError}</p>}

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className={`${card} col-span-2 lg:col-span-1`}>
          <p className="text-gray-400 text-sm mb-3 flex items-center gap-2"><ShieldAlert size={16} /> Risk</p>
          <SeverityBadge risk={record.severity} />
          {record.severitySource ? <RiskBreakdown record={record} /> : <p className="text-xs text-gray-500 mt-3">CodeBERT label: {record.label}</p>}
        </div>
        <div className={card}>
          <p className="text-gray-400 text-sm mb-2">CodeBERT confidence</p>
          <p className="text-3xl font-bold" style={{ color: SEVERITY_COLORS[record.modelSeverity] }}>
            {(record.confidence * 100).toFixed(1)}%
          </p>
        </div>
        <div className={card}>
          <p className="text-gray-400 text-sm mb-2">Files changed</p>
          <p className="text-3xl font-bold">{record.filesChanged ?? "—"}</p>
        </div>
        <div className={card}>
          <p className="text-gray-400 text-sm mb-2">Lines</p>
          <p className="text-2xl font-bold">
            {record.additions != null ? (
              <><span className="text-green-400">+{record.additions}</span> <span className="text-red-400">−{record.deletions}</span></>
            ) : "—"}
          </p>
        </div>
        <div className={card}>
          <p className="text-gray-400 text-sm mb-2">Author</p>
          <p className="text-xl font-bold break-all">{record.author ?? "—"}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Explanation */}
        <div className={`${card} xl:col-span-2`}>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Sparkles size={20} className="text-purple-400" /> AI Risk Explanation
          </h2>
          <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">
            {record.explanation || "No explanation was generated."}
          </p>
          <p className="text-xs text-gray-500 mt-4">
            {record.explanationSource === "scan"
              ? "Written from the automated diff scan. The fine-tuned Phi-2 model is only used for changes that resemble its training data (detected risk patterns, docs or CSS changes)."
              : "Generated by the fine-tuned Phi-2 model."}
          </p>
        </div>

        {/* Feedback */}
        <div className={card}>
          <h2 className="text-xl font-bold mb-2">Was this prediction correct?</h2>
          <p className="text-sm text-gray-400 mb-4">
            Your answer is used to measure false positives and false negatives in Analytics.
          </p>
          <div className="space-y-2">
            <button
              onClick={() => sendFeedback(record.severity)}
              disabled={!!busy}
              className={`w-full px-4 py-2.5 rounded-xl border text-left transition-all disabled:opacity-50 ${
                record.feedback === record.severity ? "border-green-500 bg-green-500/10 text-green-300" : "border-gray-700 hover:border-green-500"
              }`}
            >
              ✓ Yes, {record.severity} is correct
            </button>
            {SEVERITIES.filter((s) => s !== record.severity).map((s) => (
              <button
                key={s}
                onClick={() => sendFeedback(s)}
                disabled={!!busy}
                className={`w-full px-4 py-2.5 rounded-xl border text-left transition-all disabled:opacity-50 ${
                  record.feedback === s ? "border-orange-500 bg-orange-500/10 text-orange-300" : "border-gray-700 hover:border-orange-500"
                }`}
              >
                No, it is actually {s}
              </button>
            ))}
            {record.feedback && (
              <button onClick={() => sendFeedback(null)} disabled={!!busy} className="text-sm text-gray-500 hover:text-gray-300">
                Clear feedback
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Run history */}
      {otherRuns.length > 1 && (
        <div className={card}>
          <h2 className="text-xl font-bold mb-4">Analysis history ({otherRuns.length} runs)</h2>
          <div className="space-y-2">
            {otherRuns.map((r) => (
              <Link
                key={r.analysisId}
                to={`/pull-requests/${r.analysisId}`}
                className={`flex flex-wrap items-center gap-4 p-3 rounded-xl border ${
                  r.analysisId === record.analysisId ? "border-blue-500 bg-blue-500/5" : "border-gray-800 hover:border-gray-600"
                }`}
              >
                <SeverityBadge risk={r.severity} />
                <span className="text-gray-300">{(r.confidence * 100).toFixed(1)}%</span>
                <span className="text-gray-500 text-sm">{new Date(r.analyzedAt).toLocaleString()}</span>
                {r.analysisId === record.analysisId && <span className="text-blue-400 text-sm ml-auto">viewing</span>}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Changed files */}
      <div className={card}>
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <FileCode2 size={20} className="text-blue-400" /> Changed files
          {files.data && <span className="text-gray-500 font-normal text-base">({files.data.length})</span>}
        </h2>
        {files.loading && (
          <p className="text-gray-400 flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Loading files from GitHub...</p>
        )}
        {files.error && <p className="text-red-400 text-sm">{files.error}</p>}
        {files.data?.length === 0 && <p className="text-gray-400">No changed files.</p>}
        <div className="space-y-2">
          {files.data?.map((file) => <FileDiff key={file.filename} file={file} />)}
        </div>
        <p className="text-xs text-gray-500 mt-4">Shows the current state on GitHub, which may differ from when this analysis ran.</p>
      </div>
    </div>
  )
}

export default PRDetails
