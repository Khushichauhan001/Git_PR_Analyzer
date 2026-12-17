import { Link } from "react-router-dom"
import SuggestionCard from "./SuggestionCard"
import { displayTitle, repoLabel } from "../utils/analysisHistory"

const FIXES = {
  Critical: "Block the merge and require a security review of the flagged changes.",
  Medium: "Ask a reviewer to check the risky areas before merging.",
}

const shorten = (text, max = 220) =>
  text && text.length > max ? `${text.slice(0, max).trim()}…` : text

// Recommendations derived from the user's own analysis history.
const buildSuggestions = (records, runs) => {
  const suggestions = []

  // Riskiest PRs first, using Phi-2's explanation as the message.
  records
    .filter((r) => r.severity !== "Safe")
    .sort((a, b) => (a.severity === b.severity ? b.confidence - a.confidence : a.severity === "Critical" ? -1 : 1))
    .slice(0, 3)
    .forEach((r) => {
      suggestions.push({
        id: `risk-${r.analysisId ?? r.id}`,
        type: r.severity,
        title: `${r.severity}: ${displayTitle(r)}`,
        message: shorten(r.explanation) || `${repoLabel(r)} was classified ${r.severity}.`,
        fix: FIXES[r.severity],
        tag: `${(r.confidence * 100).toFixed(0)}% confidence`,
        link: r.analysisId ? `/pull-requests/${r.analysisId}` : null,
      })
    })

  // Repositories with repeated critical findings.
  const criticalByRepo = {}
  records
    .filter((r) => r.severity === "Critical")
    .forEach((r) => (criticalByRepo[repoLabel(r)] = (criticalByRepo[repoLabel(r)] ?? 0) + 1))
  Object.entries(criticalByRepo)
    .filter(([, count]) => count >= 2)
    .forEach(([repo, count]) =>
      suggestions.push({
        id: `repo-${repo}`,
        type: "Critical",
        title: `Repeated critical risk in ${repo}`,
        message: `${count} pull requests in ${repo} were classified Critical.`,
        fix: "Turn on branch protection with required reviews for this repository.",
        tag: "Pattern",
      }),
    )

  // Low-confidence predictions deserve a human look.
  const lowConfidence = records.filter((r) => r.confidence < 0.6)
  if (lowConfidence.length) {
    suggestions.push({
      id: "low-confidence",
      type: "Medium",
      title: "Low-confidence predictions",
      message: `${lowConfidence.length} analys${lowConfidence.length > 1 ? "es have" : "is has"} less than 60% model confidence.`,
      fix: "Review these PRs manually and record the correct risk as feedback.",
      tag: "Model quality",
      link: "/pull-requests",
    })
  }

  // Encourage feedback so false positives/negatives can be measured.
  const unreviewed = runs.filter((r) => r.analysisId && !r.feedback).length
  if (unreviewed) {
    suggestions.push({
      id: "feedback",
      type: "Low",
      title: "Help measure accuracy",
      message: `${unreviewed} analys${unreviewed > 1 ? "es have" : "is has"} no reviewer feedback yet.`,
      fix: "Open a PR's details and mark whether the predicted risk was correct.",
      tag: "Feedback",
      link: "/analytics",
    })
  }

  return suggestions
}

const AISuggestions = ({ records = [], runs = [] }) => {
  const suggestions = buildSuggestions(records, runs)

  return (
    <div className="mt-10">

      <div className="flex items-center justify-between mb-6 gap-4">

        <h2 className="text-3xl font-bold">
          AI Security Suggestions
        </h2>

        <Link to="/repositories" className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg transition-all shrink-0">
          Analyze New PR
        </Link>

      </div>

      <div className="grid grid-cols-1 gap-5">

        {suggestions.length === 0 && (
          <SuggestionCard
            type="Low"
            title="No suggestions yet"
            message="Analyze pull requests to get recommendations based on their risk."
            fix="Paste a PR URL above or pick a repository."
            tag="Getting started"
          />
        )}

        {suggestions.map((item) => (
          <SuggestionCard key={item.id} {...item} />
        ))}

      </div>

    </div>
  )
}

export default AISuggestions
