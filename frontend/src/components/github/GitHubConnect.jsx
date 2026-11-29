import { useState } from "react"
import { KeyRound, Unplug, LoaderCircle, ExternalLink } from "lucide-react"
import api, { errorMessage } from "../../api/client"

const TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo&description=RiskAI%20PR%20Analyzer"

const GitHubConnect = ({ status, statusError, loading, hasUserToken, onConnect, onDisconnect }) => {
  const [input, setInput] = useState("")
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState("")

  const connect = async () => {
    const token = input.trim()
    if (!token) return

    setChecking(true)
    setError("")
    try {
      // Verify the token before saving it.
      await api.get("/github/status", { headers: { "X-GitHub-Token": token } })
      onConnect(token)
      setInput("")
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="bg-[#111827] border border-gray-800 rounded-3xl p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-4">
          {status?.avatar_url ? (
            <img src={status.avatar_url} alt="" className="w-12 h-12 rounded-2xl" />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-[#0B0F19] border border-gray-800 flex items-center justify-center">
              <KeyRound size={22} className="text-gray-400" />
            </div>
          )}

          <div>
            <h2 className="text-xl font-bold">GitHub Connection</h2>
            <p className="text-sm text-gray-400">
              {loading
                ? "Checking connection..."
                : statusError
                ? statusError
                : status?.source === "user"
                ? `Connected as ${status.login}`
                : status?.source === "server"
                ? `Using the server token (${status.login})`
                : "Not connected: public repos only, 60 GitHub requests/hour"}
              {status?.rate_limit && !statusError && (
                <span className="text-gray-500">
                  {" "}• {status.rate_limit.remaining}/{status.rate_limit.limit} requests left
                </span>
              )}
            </p>
          </div>
        </div>

        {hasUserToken ? (
          <button
            onClick={onDisconnect}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-700 hover:border-red-500 hover:text-red-400 transition-all"
          >
            <Unplug size={18} /> Disconnect
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3 lg:w-[520px]">
            <input
              type="password"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && connect()}
              placeholder="Paste a GitHub personal access token"
              autoComplete="off"
              className="flex-1 bg-[#0B0F19] border border-gray-700 rounded-xl px-4 py-2 outline-none focus:border-blue-500"
            />
            <button
              onClick={connect}
              disabled={checking || !input.trim()}
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 px-5 py-2 rounded-xl disabled:opacity-50"
            >
              {checking && <LoaderCircle size={18} className="animate-spin" />}
              Connect
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-red-400 text-sm mt-3">{error}</p>}

      {!hasUserToken && (
        <p className="text-xs text-gray-500 mt-3">
          The token is kept only in this browser.{" "}
          <a href={TOKEN_URL} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
            Create a token (repo scope) <ExternalLink size={12} />
          </a>{" "}
          to analyze private repos.
        </p>
      )}
    </div>
  )
}

export default GitHubConnect
