import { useState, useEffect, useMemo } from "react";
import StatsCard from "../components/StatsCard"
import PRTable from "../components/PRTable"
import RiskPieChart from "../charts/RiskPieChart"
import WeeklyActivityChart from "../charts/WeeklyActivityChart"
import AISuggestions from "../components/AISuggestions"
import ActivityFeed from "../components/ActivityFeed"
import TerminalLogs from "../components/TerminalLogs"
import PRAnalyzer from "../components/PRAnalyzer"
import {
  fetchHistory,
  upsertRecord,
  computeStats,
  buildPieData,
  buildWeeklyData,
  percentOf,
} from "../utils/analysisHistory"

const Dashboard = () => {
  const [history, setHistory] = useState([])
  const [historyError, setHistoryError] = useState("")

  useEffect(() => {
    let cancelled = false

    fetchHistory()
      .then((records) => {
        // Keep anything analyzed while the request was in flight.
        if (!cancelled) setHistory((prev) => records.reduce(
          (acc, record) => acc.some((r) => r.id === record.id) ? acc : [...acc, record],
          prev,
        ))
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setHistoryError("Could not load analysis history from the server.")
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleAnalysisComplete = (record) => {
    setHistory((prev) => upsertRecord(prev, record))
  }

  const stats = useMemo(() => computeStats(history), [history])
  const pieData = useMemo(() => buildPieData(stats), [stats])
  const weeklyData = useMemo(() => buildWeeklyData(history), [history])

  const shareText = (count) =>
    stats.total === 0
      ? "No PRs analyzed yet"
      : `${percentOf(count, stats.total)}% of analyzed PRs`

  return (
    <div className="space-y-8">

      {/* Heading */}

      <div>

        <h1 className="text-3xl sm:text-4xl font-bold">
          PR Risk Dashboard
        </h1>

        <p className="text-gray-400 mt-2 mb-6">
          Monitor pull request vulnerabilities and AI risk analysis
        </p>

        <PRAnalyzer onAnalysisComplete={handleAnalysisComplete} />

        {historyError && (
          <p className="text-red-400 text-sm">
            {historyError}
          </p>
        )}

      </div>

      {/* Stats */}
      <div
        className="
          grid
          grid-cols-1
          sm:grid-cols-2
          xl:grid-cols-4
          gap-5
        "
      >

        <StatsCard
          title="Total PRs"
          value={stats.total}
          color="text-blue-400"
          type="total"
          subtitle={stats.total === 0 ? "No PRs analyzed yet" : "Unique PRs analyzed"}
        />

        <StatsCard
          title="Critical Risks"
          value={stats.critical}
          color="text-red-400"
          type="critical"
          subtitle={shareText(stats.critical)}
        />

        <StatsCard
          title="Medium Risks"
          value={stats.medium}
          color="text-yellow-400"
          type="medium"
          subtitle={shareText(stats.medium)}
        />

        <StatsCard
          title="Safe PRs"
          value={stats.safe}
          color="text-green-400"
          type="safe"
          subtitle={shareText(stats.safe)}
        />

      </div>

      {/* Table */}
      <PRTable analyses={history} />

      {/* Charts */}
      <div
        className="
          grid
          grid-cols-1
          xl:grid-cols-2
          gap-6
        "
      >

        <RiskPieChart data={pieData} total={stats.total} />

        <WeeklyActivityChart data={weeklyData} />

      </div>
         <ActivityFeed />       
      {/* i might remove it later at the end of project if i donot like the Dashboard , it donot provide much info and just consume space */}
       
      <TerminalLogs />

      {/* AI Suggestions */}
      <AISuggestions />

    </div>
  )
}

export default Dashboard