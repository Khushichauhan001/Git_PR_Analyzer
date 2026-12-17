import api from "../api/client"
import { mapRisk, SEVERITIES } from "./riskMapping"

// Analysis history is stored in PostgreSQL by the backend.
// Returns every run (newest first); use latestPerPr() for one row per PR.
export const fetchHistory = async () => {
  const response = await api.get("/history", {
    params: { limit: 5000, latest_only: false },
  })
  return response.data.map(fromApi)
}

// https://github.com/owner/repo/pull/123[/files][?x] -> { owner, repo, number, url }
export const parsePrUrl = (prUrl) => {
  const match = prUrl
    .trim()
    .match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i)

  if (!match) return null

  const [, owner, repo, number] = match
  return {
    owner,
    repo,
    number: Number(number),
    url: `https://github.com/${owner}/${repo}/pull/${number}`,
  }
}

// Converts a backend analysis (from /history or /predict) into the UI record shape.
// `id` is the PR URL so the dashboard shows one row per PR;
// `analysisId` is the database row id (null if the backend couldn't save it).
export const fromApi = (item) => ({
  id: item.pr_url,
  analysisId: item.id ?? null,
  url: item.pr_url,
  owner: item.owner,
  repo: item.repo,
  number: item.pr_number,
  source: item.source ?? "pr",
  branch: item.branch ?? null,
  baseBranch: item.base_branch ?? null,
  label: item.label,
  severity: item.severity ?? mapRisk(item.label),
  confidence: item.confidence,
  modelSeverity: item.model_severity ?? mapRisk(item.label),
  scanSeverity: item.scan_severity ?? null,
  severitySource: item.severity_source ?? null,
  scanFindings: item.scan_findings ?? [],
  explanation: item.explanation,
  explanationSource: item.explanation_source ?? null,
  title: item.title ?? null,
  author: item.author ?? null,
  filesChanged: item.files_changed ?? null,
  additions: item.additions ?? null,
  deletions: item.deletions ?? null,
  feedback: item.feedback ?? null,
  analyzedAt: item.created_at ?? new Date().toISOString(),
  saved: item.saved ?? true,
})

// "owner/repo #12" or "owner/repo feature → main"
export const targetLabel = (record) =>
  record.source === "branch"
    ? `${record.branch} → ${record.baseBranch}`
    : record.number != null
    ? `#${record.number}`
    : ""

export const repoLabel = (record) =>
  record.repo ? `${record.owner}/${record.repo}` : record.url

export const displayTitle = (record) =>
  record.title || `${repoLabel(record)} ${targetLabel(record)}`.trim()

// Newest run for each PR/branch, newest first. `runs` must be newest first.
export const latestPerPr = (runs) => {
  const seen = new Set()
  return runs.filter((run) => {
    if (seen.has(run.id)) return false
    seen.add(run.id)
    return true
  })
}

export const computeStats = (history) => {
  const counts = { Critical: 0, Medium: 0, Safe: 0 }
  history.forEach((item) => {
    counts[item.severity] = (counts[item.severity] ?? 0) + 1
  })

  return {
    total: history.length,
    critical: counts.Critical,
    medium: counts.Medium,
    safe: counts.Safe,
  }
}

export const SEVERITY_RANK = { Safe: 0, Medium: 1, Critical: 2 }

// Compare model predictions with reviewer feedback.
// False positive: model said riskier than reality; false negative: model missed risk.
export const feedbackStats = (runs) => {
  const reviewed = runs.filter((r) => r.feedback && r.analysisId)
  const matrix = {}
  SEVERITIES.forEach((p) => {
    matrix[p] = {}
    SEVERITIES.forEach((a) => (matrix[p][a] = 0))
  })

  let correct = 0
  let falsePositives = 0
  let falseNegatives = 0

  reviewed.forEach((r) => {
    matrix[r.severity][r.feedback] += 1
    const diff = SEVERITY_RANK[r.severity] - SEVERITY_RANK[r.feedback]
    if (diff === 0) correct += 1
    else if (diff > 0) falsePositives += 1
    else falseNegatives += 1
  })

  return {
    reviewed: reviewed.length,
    correct,
    falsePositives,
    falseNegatives,
    accuracy: percentOf(correct, reviewed.length),
    matrix,
  }
}

// Last `days` days ending today, with a count per severity.
export const buildDailySeverity = (runs, days = 30, now = new Date()) => {
  const buckets = []
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(now)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - offset)
    buckets.push({
      key: date.toDateString(),
      date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      Critical: 0,
      Medium: 0,
      Safe: 0,
    })
  }
  const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]))
  runs.forEach((r) => {
    const bucket = byKey[new Date(r.analyzedAt).toDateString()]
    if (bucket) bucket[r.severity] += 1
  })
  return buckets
}

export const buildRepoBreakdown = (records, limit = 8) => {
  const byRepo = {}
  records.forEach((r) => {
    const name = repoLabel(r)
    byRepo[name] ??= { repo: name, Critical: 0, Medium: 0, Safe: 0, total: 0 }
    byRepo[name][r.severity] += 1
    byRepo[name].total += 1
  })
  return Object.values(byRepo)
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
}

export const buildConfidenceBuckets = (runs) => {
  const buckets = ["<50%", "50-60%", "60-70%", "70-80%", "80-90%", "90-100%"].map(
    (range) => ({ range, count: 0 }),
  )
  runs.forEach((r) => {
    const pct = r.confidence * 100
    const index = pct < 50 ? 0 : Math.min(5, Math.floor((pct - 50) / 10) + 1)
    buckets[index].count += 1
  })
  return buckets
}

export const percentOf = (part, total) =>
  total === 0 ? 0 : Math.round((part / total) * 100)

export const buildPieData = (stats) => {
  const values = {
    Critical: stats.critical,
    Medium: stats.medium,
    Safe: stats.safe,
  }

  return SEVERITIES.map((name) => ({
    name,
    value: values[name],
    percent: percentOf(values[name], stats.total),
  }))
}

// Last 7 days ending today, oldest first.
export const buildWeeklyData = (history, now = new Date()) => {
  const days = []

  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(now)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - offset)
    days.push({
      key: date.toDateString(),
      day: date.toLocaleDateString("en-US", { weekday: "short" }),
      prs: 0,
      critical: 0,
    })
  }

  const byKey = Object.fromEntries(days.map((d) => [d.key, d]))

  history.forEach((item) => {
    const bucket = byKey[new Date(item.analyzedAt).toDateString()]
    if (!bucket) return
    bucket.prs += 1
    if (item.severity === "Critical") bucket.critical += 1
  })

  return days
}

export const timeAgo = (iso, now = Date.now()) => {
  const seconds = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min${minutes > 1 ? "s" : ""} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr${hours > 1 ? "s" : ""} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days > 1 ? "s" : ""} ago`
}
