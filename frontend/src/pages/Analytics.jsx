import { useMemo, useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useApp } from "../context/AppContext"
import {
  buildConfidenceBuckets,
  buildDailySeverity,
  buildRepoBreakdown,
  feedbackStats,
  percentOf,
} from "../utils/analysisHistory"
import { SEVERITIES, SEVERITY_COLORS } from "../utils/riskMapping"

const card = "bg-[#111827] border border-gray-800 rounded-3xl p-6"
const tooltipStyle = {
  contentStyle: { background: "#0B0F19", border: "1px solid #1f2937", borderRadius: 12 },
  cursor: { fill: "rgba(59,130,246,0.08)" },
}
const axis = { stroke: "#9ca3af", fontSize: 12 }

const Kpi = ({ label, value, sub, color = "text-white" }) => (
  <div className={card}>
    <p className="text-gray-400 text-sm">{label}</p>
    <p className={`text-3xl font-bold mt-2 ${color}`}>{value}</p>
    {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
  </div>
)

const SeverityBars = ({ stackId = "s" }) =>
  SEVERITIES.map((s) => (
    <Bar key={s} dataKey={s} stackId={stackId} fill={SEVERITY_COLORS[s]} />
  ))

const Analytics = () => {
  const { runs, latest } = useApp()
  const [days, setDays] = useState(30)

  const daily = useMemo(() => buildDailySeverity(runs, days), [runs, days])
  const byRepo = useMemo(() => buildRepoBreakdown(latest), [latest])
  const confidence = useMemo(() => buildConfidenceBuckets(runs), [runs])
  const feedback = useMemo(() => feedbackStats(runs), [runs])

  const avgConfidence = runs.length
    ? ((runs.reduce((sum, r) => sum + r.confidence, 0) / runs.length) * 100).toFixed(1)
    : "0.0"
  const critical = latest.filter((r) => r.severity === "Critical").length

  if (runs.length === 0) {
    return (
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl sm:text-4xl font-bold">Analytics</h1>
        <div className={`${card} mt-6 text-center text-gray-400`}>
          No analyses yet. Charts appear once you analyze pull requests.
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold">Analytics</h1>
        <p className="text-gray-400 mt-2">Risk trends, repositories and model accuracy from your analysis history.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Kpi label="Analyses run" value={runs.length} />
        <Kpi label="Unique PRs / branches" value={latest.length} />
        <Kpi label="Critical rate" value={`${percentOf(critical, latest.length)}%`} color="text-red-400" sub={`${critical} critical`} />
        <Kpi label="Avg. confidence" value={`${avgConfidence}%`} color="text-blue-400" />
        <Kpi
          label="Model accuracy"
          value={feedback.reviewed ? `${feedback.accuracy}%` : "—"}
          color="text-green-400"
          sub={feedback.reviewed ? `from ${feedback.reviewed} reviewed` : "needs reviewer feedback"}
        />
      </div>

      {/* Trend */}
      <div className={card}>
        <div className="flex items-center justify-between mb-4 gap-3">
          <h2 className="text-xl font-bold">Risk trend</h2>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={daily}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="date" {...axis} minTickGap={16} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip {...tooltipStyle} />
            <Legend />
            {SeverityBars({})}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Repos */}
        <div className={card}>
          <h2 className="text-xl font-bold mb-4">Risk by repository</h2>
          <ResponsiveContainer width="100%" height={Math.max(200, byRepo.length * 44)}>
            <BarChart data={byRepo} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis type="number" allowDecimals={false} {...axis} />
              <YAxis type="category" dataKey="repo" width={150} {...axis} tickFormatter={(v) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
              <Tooltip {...tooltipStyle} />
              {SeverityBars({})}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Confidence */}
        <div className={card}>
          <h2 className="text-xl font-bold mb-4">Model confidence distribution</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={confidence}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="range" {...axis} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="count" name="Analyses" fill="#3b82f6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-500 mt-2">Low-confidence predictions are the best candidates for manual review.</p>
        </div>
      </div>

      {/* Accuracy */}
      <div className={card}>
        <h2 className="text-xl font-bold mb-1">Prediction accuracy (reviewer feedback)</h2>
        <p className="text-sm text-gray-400 mb-5">
          Mark predictions as correct or incorrect on each PR&apos;s details page. A false positive means the model
          rated a PR riskier than it is; a false negative means it missed risk.
        </p>

        {feedback.reviewed === 0 ? (
          <p className="text-gray-500">No feedback recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#0B0F19] border border-gray-800">
                <p className="text-gray-400 text-sm">Correct</p>
                <p className="text-2xl font-bold text-green-400">{feedback.correct}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0B0F19] border border-gray-800">
                <p className="text-gray-400 text-sm">False positives (over-flagged)</p>
                <p className="text-2xl font-bold text-orange-400">{feedback.falsePositives}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0B0F19] border border-gray-800">
                <p className="text-gray-400 text-sm">False negatives (missed risk)</p>
                <p className="text-2xl font-bold text-red-400">{feedback.falseNegatives}</p>
              </div>
            </div>

            <div className="lg:col-span-2 overflow-x-auto">
              <p className="text-sm text-gray-400 mb-2">Confusion matrix (rows: predicted, columns: actual)</p>
              <table className="w-full min-w-[360px] text-center">
                <thead>
                  <tr className="text-gray-400 text-sm">
                    <th className="p-2 text-left">Predicted ↓ / Actual →</th>
                    {SEVERITIES.map((a) => <th key={a} className="p-2">{a}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {SEVERITIES.map((p) => (
                    <tr key={p} className="border-t border-gray-800">
                      <td className="p-3 text-left font-semibold" style={{ color: SEVERITY_COLORS[p] }}>{p}</td>
                      {SEVERITIES.map((a) => {
                        const value = feedback.matrix[p][a]
                        return (
                          <td
                            key={a}
                            className={`p-3 text-lg font-bold ${p === a ? "text-green-400 bg-green-500/5" : value ? "text-orange-400 bg-orange-500/5" : "text-gray-600"}`}
                          >
                            {value}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Analytics
