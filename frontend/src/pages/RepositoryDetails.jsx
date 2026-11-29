import { useEffect } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, LoaderCircle } from "lucide-react"
import RepoWorkspace from "../components/github/RepoWorkspace"
import useApiGet from "../hooks/useApiGet"
import { useApp } from "../context/AppContext"

const RepositoryDetails = () => {
  const { owner, repo: name } = useParams()
  const { token, setActiveRepo } = useApp()

  const repo = useApiGet(`/github/repos/${owner}/${name}`, {}, token)

  useEffect(() => {
    if (repo.data) setActiveRepo(repo.data)
  }, [repo.data, setActiveRepo])

  return (
    <div className="space-y-6">
      <Link
        to="/repositories"
        className="inline-flex items-center gap-2 text-gray-400 hover:text-blue-400"
      >
        <ArrowLeft size={18} /> All repositories
      </Link>

      {repo.loading && (
        <p className="text-gray-400 flex items-center gap-2">
          <LoaderCircle size={18} className="animate-spin" /> Loading {owner}/{name}...
        </p>
      )}

      {repo.error && (
        <div className="bg-[#111827] border border-red-500/40 rounded-3xl p-6">
          <p className="text-red-400 font-semibold">Could not open {owner}/{name}</p>
          <p className="text-gray-400 mt-1">{repo.error}</p>
          <button onClick={repo.reload} className="mt-4 px-4 py-2 rounded-xl border border-gray-700 hover:border-blue-500">
            Try again
          </button>
        </div>
      )}

      {repo.data && <RepoWorkspace key={repo.data.full_name} repo={repo.data} token={token} />}
    </div>
  )
}

export default RepositoryDetails
