import { useState } from "react"
import { ChevronDown, ChevronRight, ShieldAlert } from "lucide-react"
import { SEVERITY_COLORS } from "../utils/riskMapping"

const lineColor = (line) =>
  line.startsWith("+") ? "text-green-400 bg-green-500/5"
  : line.startsWith("-") ? "text-red-400 bg-red-500/5"
  : line.startsWith("@@") ? "text-blue-400"
  : "text-gray-400"

// One changed file from GitHub; lines flagged by the diff scan are highlighted.
const FileDiff = ({ file, flagged }) => {
  const lines = file.patch?.split("\n") ?? []
  const flagCount = lines.filter((line) => flagged.has(line)).length
  const [open, setOpen] = useState(flagCount > 0)

  return (
    <div className={`border rounded-2xl overflow-hidden ${flagCount ? "border-red-500/40" : "border-gray-800"}`}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-[#0B0F19] hover:bg-[#0f1424] text-left"
      >
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="font-mono text-sm break-all flex-1">{file.filename}</span>
        {flagCount > 0 && (
          <span className="flex items-center gap-1 text-xs text-red-400">
            <ShieldAlert size={14} /> {flagCount} risky line{flagCount > 1 ? "s" : ""}
          </span>
        )}
        <span className="text-xs text-gray-500">{file.status}</span>
        <span className="text-xs text-green-400">+{file.additions}</span>
        <span className="text-xs text-red-400">−{file.deletions}</span>
      </button>
      {open && (
        <div className="overflow-x-auto bg-[#0B0F19] border-t border-gray-800">
          {file.patch ? (
            <pre className="text-xs font-mono p-3 min-w-fit">
              {lines.map((line, i) => {
                const finding = flagged.get(line)
                return (
                  <div
                    key={i}
                    className={`px-2 whitespace-pre ${lineColor(line)} ${finding ? "border-l-4 font-semibold" : ""}`}
                    style={finding ? { borderColor: SEVERITY_COLORS[finding.severity], background: `${SEVERITY_COLORS[finding.severity]}22` } : undefined}
                  >
                    {line || " "}
                    {finding && (
                      <span className="ml-4 px-2 py-0.5 rounded-full text-[10px] font-sans" style={{ color: SEVERITY_COLORS[finding.severity], background: "#0B0F19" }}>
                        ⚠ {finding.text}
                      </span>
                    )}
                  </div>
                )
              })}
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

export default FileDiff
