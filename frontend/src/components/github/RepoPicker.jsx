import { useState } from "react"
import { Search, Lock, Star, LoaderCircle } from "lucide-react"
import useApiGet from "../../hooks/useApiGet"

const RepoPicker = ({ token, connected, selected, onSelect }) => {
  const [input, setInput] = useState("")
  const [query, setQuery] = useState("")

  const { data: repos, error, loading } = useApiGet(
    query || connected ? "/github/repos" : null,
    query ? { q: query } : {},
    token,
  )

  return (
    <div className="bg-[#111827] border border-gray-800 rounded-3xl p-6">
      <h2 className="text-xl font-bold mb-4">Select a Repository</h2>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          setQuery(input.trim())
        }}
        className="flex gap-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="owner/repo, GitHub URL, or search keywords"
          className="flex-1 min-w-0 bg-[#0B0F19] border border-gray-700 rounded-xl px-4 py-3 outline-none focus:border-blue-500"
        />
        <button className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-5 rounded-xl">
          <Search size={18} />
          <span className="hidden sm:inline">Find</span>
        </button>
      </form>

      <div className="mt-5">
        {!query && !connected && (
          <p className="text-gray-400 text-sm">
            Enter any public repository (e.g. <span className="text-gray-300">facebook/react</span>).
            Connect GitHub to see your own and private repositories here.
          </p>
        )}

        {loading && (
          <p className="text-gray-400 flex items-center gap-2">
            <LoaderCircle size={18} className="animate-spin" /> Loading repositories...
          </p>
        )}

        {error && <p className="text-red-400">{error}</p>}

        {repos && repos.length === 0 && (
          <p className="text-gray-400">No repositories found.</p>
        )}

        {repos && repos.length > 0 && (
          <>
            <p className="text-sm text-gray-500 mb-3">
              {query ? `Results for "${query}"` : "Your repositories (recently updated)"}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {repos.map((repo) => (
                <button
                  key={repo.full_name}
                  onClick={() => onSelect(repo)}
                  className={`text-left p-4 rounded-2xl bg-[#0B0F19] border transition-all hover:border-blue-500 ${
                    selected?.full_name === repo.full_name ? "border-blue-500" : "border-gray-800"
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="truncate">{repo.full_name}</span>
                    {repo.private && <Lock size={14} className="text-yellow-400 shrink-0" />}
                  </div>
                  {repo.description && (
                    <p className="text-sm text-gray-400 mt-1 line-clamp-2">{repo.description}</p>
                  )}
                  <div className="flex items-center gap-4 text-xs text-gray-500 mt-2">
                    {repo.language && <span>{repo.language}</span>}
                    <span className="flex items-center gap-1">
                      <Star size={12} /> {repo.stars}
                    </span>
                    <span>default: {repo.default_branch}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default RepoPicker
