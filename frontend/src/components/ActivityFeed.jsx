import {
  ShieldAlert,
  Activity,
  CheckCircle2,
} from "lucide-react"
import { Link } from "react-router-dom"
import { displayTitle, repoLabel, timeAgo } from "../utils/analysisHistory"

const EVENT_STYLE = {
  Critical: { icon: <ShieldAlert size={18} />, color: "text-red-400", verb: "Critical risk detected" },
  Medium: { icon: <Activity size={18} />, color: "text-yellow-400", verb: "Medium risk detected" },
  Safe: { icon: <CheckCircle2 size={18} />, color: "text-green-400", verb: "Marked safe" },
}

const ActivityFeed = ({ runs = [] }) => {
  const activities = runs.slice(0, 6).map((run, index) => ({
    id: run.analysisId ?? `unsaved-${index}`,
    link: run.analysisId ? `/pull-requests/${run.analysisId}` : null,
    ...EVENT_STYLE[run.severity],
    title: `${EVENT_STYLE[run.severity].verb}: ${displayTitle(run)}`,
    description: `${repoLabel(run)} • ${(run.confidence * 100).toFixed(1)}% confidence${run.source === "branch" ? " • branch" : ""}`,
    time: timeAgo(run.analyzedAt),
  }))


  return (
    <div
      className="
        bg-[#111827]/80
        border border-gray-800
        rounded-3xl
        p-5

        backdrop-blur-lg
      "
    >

      {/* Heading */}
      <div className="flex items-center justify-between mb-6">

        <div>

          <h2 className="text-2xl font-bold">
            Live AI Security Feed
          </h2>

          <p className="text-gray-400 text-sm mt-1">
            Latest analysis results
          </p>

        </div>

        <div
          className="
            flex items-center gap-2

            bg-green-500/10
            text-green-400

            px-3 py-1
            rounded-full

            text-sm
          "
        >

          <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />

          {runs.length} analyses

        </div>

      </div>

      {/* Activities */}
      <div className="space-y-4">

        {activities.length === 0 && (
          <p className="text-gray-400 text-sm">No activity yet. Analyze a PR to see events here.</p>
        )}

        {activities.map((activity) => (
          <Link
            to={activity.link ?? "#"}
            key={activity.id}
            className="
              flex items-start
              gap-4

              p-4

              rounded-2xl

              bg-[#0B0F19]
              border border-gray-800

              hover:border-blue-500

              transition-all
            "
          >

            {/* Icon */}
            <div
              className={`
                w-10 h-10
                rounded-2xl

                bg-[#111827]

                flex items-center justify-center

                ${activity.color}
              `}
            >
              {activity.icon}
            </div>

            {/* Content */}
            <div className="flex-1">

              <h3 className="font-semibold mb-1">
                {activity.title}
              </h3>

              <p className="text-sm text-gray-400">
                {activity.description}
              </p>

            </div>

            {/* Time */}
            <p className="text-xs text-gray-500">
              {activity.time}
            </p>

          </Link>
        ))}

      </div>

    </div>
  )
}

export default ActivityFeed