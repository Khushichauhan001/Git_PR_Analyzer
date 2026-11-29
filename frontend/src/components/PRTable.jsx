import SeverityBadge from "./SeverityBadge"
import { Link } from "react-router-dom"
import { timeAgo, displayTitle, repoLabel, targetLabel } from "../utils/analysisHistory"

const PRTable = ({ analyses = [], limit = 10 }) => {
  const rows = analyses.slice(0, limit)

  return (
    <div className="mt-10 bg-[#111827] border border-gray-800 rounded-2xl p-5">
      <h2 className="text-2xl font-semibold mb-5">
        Recent Pull Requests
      </h2>

      {rows.length === 0 ? (
        <p className="text-gray-400 py-6 text-center">
          No pull requests analyzed yet. Paste a GitHub PR URL above to get started.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>
              <tr className="text-left text-gray-400 border-b border-gray-800">
                <th className="pb-4">Pull Request</th>
                <th className="pb-4">Severity</th>
                <th className="pb-4">Confidence</th>
                <th className="pb-4">Analyzed</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((pr) => (
                <tr
                  key={pr.id}
                  className="border-b border-gray-900"
                >
                  <td className="py-4">
                    {pr.analysisId ? (
                      <Link to={`/pull-requests/${pr.analysisId}`} className="hover:text-blue-400">
                        {displayTitle(pr)}
                      </Link>
                    ) : (
                      <a href={pr.url} target="_blank" rel="noreferrer" className="hover:text-blue-400">
                        {displayTitle(pr)}
                      </a>
                    )}
                    {pr.title && (
                      <p className="text-xs text-gray-500 mt-1">
                        {repoLabel(pr)} {targetLabel(pr)}
                      </p>
                    )}
                  </td>

                  <td className="py-4">
                    <SeverityBadge risk={pr.severity} />
                  </td>

                  <td className="py-4">
                    {(pr.confidence * 100).toFixed(1)}%
                  </td>

                  <td className="py-4 text-gray-400 text-sm">
                    {timeAgo(pr.analyzedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default PRTable
