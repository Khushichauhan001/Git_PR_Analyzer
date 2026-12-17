import { useState } from "react"
import GitHubConnect from "../components/github/GitHubConnect"
import RepoPicker from "../components/github/RepoPicker"
import RepoWorkspace from "../components/github/RepoWorkspace"
import useApiGet from "../hooks/useApiGet"
import { getGitHubToken, setGitHubToken, clearGitHubToken } from "../utils/githubToken"

const Repositories = () => {
  const [token, setToken] = useState(getGitHubToken)
  const [selectedRepo, setSelectedRepo] = useState(null)

  const status = useApiGet("/github/status", {}, token)

  const connect = (newToken) => {
    setGitHubToken(newToken)
    setToken(newToken)
    setSelectedRepo(null)
  }

  const disconnect = () => {
    clearGitHubToken()
    setToken(null)
    setSelectedRepo(null)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold">Repositories</h1>
        <p className="text-gray-400 mt-2">
          Connect GitHub, pick any repository and branch, and analyze its pull requests or branch changes.
        </p>
      </div>

      <GitHubConnect
        status={status.data}
        statusError={status.error}
        loading={status.loading}
        hasUserToken={Boolean(token)}
        onConnect={connect}
        onDisconnect={disconnect}
      />

      <RepoPicker
        token={token}
        connected={Boolean(status.data?.connected)}
        selected={selectedRepo}
        onSelect={setSelectedRepo}
      />

      {selectedRepo && (
        <RepoWorkspace key={selectedRepo.full_name} repo={selectedRepo} token={token} />
      )}
    </div>
  )
}

export default Repositories
