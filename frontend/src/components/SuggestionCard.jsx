import { Link } from "react-router-dom"

const SuggestionCard = ({
  type,
  title,
  message,
  fix,
  tag = "AI Generated",
  link,
}) => {
  const borderColor =
    type === "Critical"
      ? "border-red-500"
      : type === "Medium"
      ? "border-yellow-500"
      : "border-green-500"

  return (
    <div
      className={`
        bg-[#111827]
        border-l-4
        ${borderColor}
        rounded-2xl
        p-5
        shadow-lg
        hover:scale-[1.01]
        transition-all duration-300
      `}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xl font-semibold">
          {title ?? `${type} Alert`}
        </h3>

        <span className="text-sm text-gray-400 shrink-0 ml-3">
          {tag}
        </span>
      </div>

      <p className="text-gray-300 mb-4">
        {message}
      </p>

      <div className="bg-[#1F2937] rounded-lg p-3 text-sm text-blue-300">
        Suggested Fix: {fix}
      </div>

      {link && (
        <Link to={link} className="inline-block mt-3 text-sm text-blue-400 hover:underline">
          View details →
        </Link>
      )}
    </div>
  )
}

export default SuggestionCard