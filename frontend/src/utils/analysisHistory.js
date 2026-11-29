import api from "../api/client"
import { mapRisk, SEVERITIES } from "./riskMapping"

// Analysis history is stored in PostgreSQL by the backend.
export const fetchHistory = async () => {
  const response = await api.get("/history", { params: { limit: 500 } })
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
  explanation: item.explanation,
  analyzedAt: item.created_at ?? new Date().toISOString(),
  saved: item.saved ?? true,
})

// Re-analyzing the same PR replaces its old record so it isn't counted twice.
export const upsertRecord = (history, record) => [
  record,
  ...history.filter((item) => item.id !== record.id),
]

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
