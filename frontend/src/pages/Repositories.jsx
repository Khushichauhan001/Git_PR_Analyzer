import { useNavigate } from "react-router-dom"
import GitHubConnect from "../components/github/GitHubConnect"
import RepoPicker from "../components/github/RepoPicker"
import { useApp } from "../context/AppContext"

const Repositories = () => {
  const navigate = useNavigate()
  const { token, github, connect, disconnect, activeRepo } = useApp()

  const openRepo = (repo) => navigate(`/repositories/${repo.owner}/${repo.name}`)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold">Repositories</h1>
        <p className="text-gray-400 mt-2">
          Connect GitHub, pick any repository and branch, and analyze its pull requests or branch changes.
        </p>
      </div>

      <GitHubConnect
        status={github.data}
        statusError={github.error}
        loading={github.loading}
        hasUserToken={Boolean(token)}
        onConnect={connect}
        onDisconnect={disconnect}
      />

      <RepoPicker
        token={token}
        connected={Boolean(github.data?.connected)}
        selected={activeRepo}
        onSelect={openRepo}
      />
    </div>
  )
}

export default Repositories
