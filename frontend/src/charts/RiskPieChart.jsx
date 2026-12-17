import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"

import { SEVERITY_COLORS } from "../utils/riskMapping"

const renderLabel = ({ percent }) =>
  percent > 0 ? `${Math.round(percent * 100)}%` : ""

const RiskPieChart = ({ data = [], total = 0 }) => {
  return (
    <div className="bg-[#111827] border border-gray-800 rounded-2xl p-5 h-[350px]">
      <h2 className="text-2xl font-semibold mb-5">
        Risk Distribution
      </h2>

      {total === 0 ? (
        <div className="h-[250px] flex items-center justify-center text-gray-400">
          No analysis data yet
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie
              data={data.filter((d) => d.value > 0)}
              dataKey="value"
              nameKey="name"
              outerRadius={90}
              label={renderLabel}
            >
              {data
                .filter((d) => d.value > 0)
                .map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={SEVERITY_COLORS[entry.name]}
                  />
                ))}
            </Pie>

            <Tooltip
              formatter={(value, name, item) => [
                `${value} PRs (${item.payload.percent}%)`,
                name,
              ]}
              contentStyle={{
                background: "#0B0F19",
                border: "1px solid #1f2937",
                borderRadius: 12,
              }}
              itemStyle={{ color: "#e5e7eb" }}
            />

            <Legend
              formatter={(value) => {
                const entry = data.find((d) => d.name === value)
                return `${value} (${entry?.percent ?? 0}%)`
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}

export default RiskPieChart
