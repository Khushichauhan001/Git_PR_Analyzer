import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts"

const WeeklyActivityChart = ({ data = [] }) => {
  return (
    <div className="bg-[#111827] border border-gray-800 rounded-2xl p-5 h-[350px]">
      <h2 className="text-2xl font-semibold mb-5">
        Weekly PR Activity
      </h2>

      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />

          <XAxis dataKey="day" stroke="#9ca3af" />

          <YAxis allowDecimals={false} stroke="#9ca3af" />

          <Tooltip
            contentStyle={{
              background: "#0B0F19",
              border: "1px solid #1f2937",
              borderRadius: 12,
            }}
          />

          <Legend />

          <Line
            type="monotone"
            dataKey="prs"
            name="PRs analyzed"
            stroke="#3b82f6"
            strokeWidth={3}
          />

          <Line
            type="monotone"
            dataKey="critical"
            name="Critical"
            stroke="#ef4444"
            strokeWidth={2}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default WeeklyActivityChart
