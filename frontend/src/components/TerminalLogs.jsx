// "14:19:11" for today, "Nov 27 14:19" for older runs.
const fmtTime = (iso) => {
  const date = new Date(iso)
  const time = date.toLocaleTimeString("en-US", { hour12: false })
  if (date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${time.slice(0, 5)}`
}

// Rebuilds a pipeline log from saved analysis results (oldest first).
const buildLogs = (runs) =>
  runs
    .slice(0, 12)
    .reverse()
    .flatMap((run) => {
      const t = fmtTime(run.analyzedAt)
      const target =
        run.source === "branch"
          ? `${run.owner}/${run.repo} ${run.branch}...${run.baseBranch}`
          : `${run.owner}/${run.repo}#${run.number}`
      const size =
        run.filesChanged != null
          ? ` (${run.filesChanged} files, +${run.additions ?? 0} -${run.deletions ?? 0})`
          : ""
      return [
        { type: "info", text: `[${t}] [INFO] Fetched diff for ${target}${size}` },
        { type: "ai", text: `[${t}] [AI] CodeBERT -> ${run.label} (${(run.confidence * 100).toFixed(1)}%)` },
        { type: "ai", text: `[${t}] [AI] Phi-2 explanation generated` },
        run.severity === "Critical"
          ? { type: "danger", text: `[${t}] [SECURITY] Critical risk in ${target}` }
          : run.severity === "Medium"
          ? { type: "warn", text: `[${t}] [WARN] Medium risk in ${target}` }
          : { type: "success", text: `[${t}] [SUCCESS] ${target} looks safe` },
      ]
    })

const getColor = (type) => {
  switch (type) {
    case "info":
      return "text-blue-400"

    case "ai":
      return "text-purple-400"

    case "danger":
      return "text-red-400"

    case "success":
      return "text-green-400"
    case "warn":
      return "text-yellow-400"

    default:
      return "text-gray-400"
  }
}

const TerminalLogs = ({ runs = [] }) => {
  const logs = buildLogs(runs)

  return (
    <div
      className="
        bg-[#111827]/80
        border border-gray-800
        rounded-3xl

        overflow-hidden
      "
    >

      {/* Header */}
      <div
        className="
          flex items-center justify-between

          px-5 py-4

          border-b border-gray-800

          bg-[#0B0F19]
        "
      >

        <div className="flex items-center gap-3">

          {/* Dots */}
          <div className="flex items-center gap-2">

            <div className="w-3 h-3 rounded-full bg-red-500" />

            <div className="w-3 h-3 rounded-full bg-yellow-500" />

            <div className="w-3 h-3 rounded-full bg-green-500" />

          </div>

          <h2 className="font-semibold">
            AI Analysis Log
          </h2>

        </div>

        <div
          className="
            flex items-center gap-2

            text-green-400
            text-sm
          "
        >

          <div className="w-2 h-2 rounded-full bg-green-400" />
          Last {Math.min(runs.length, 12)} runs

        </div>

      </div>

      {/* Logs */}
      <div
        className="
          p-5

          font-mono
          text-sm

          space-y-3

          max-h-[350px]
          overflow-y-auto
        "
      >

        {logs.length === 0 && (
          <div className="text-gray-500 px-3 py-2">$ waiting for the first analysis...</div>
        )}

        {logs.map((log, index) => (
          <div
            key={index}
            className={`
              ${getColor(log.type)}

              hover:bg-[#0B0F19]

              px-3 py-2
              rounded-lg

              transition-all
            `}
          >
            {log.text}
          </div>
        ))}

      </div>

    </div>
  )
}

export default TerminalLogs