import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import useApiGet from "../hooks/useApiGet"
import { errorMessage } from "../api/client"
import { fetchHistory, latestPerPr } from "../utils/analysisHistory"
import { clearGitHubToken, getGitHubToken, setGitHubToken } from "../utils/githubToken"

const AppContext = createContext(null)

const ACTIVE_REPO_KEY = "riskai.activeRepo"

const loadActiveRepo = () => {
  try {
    return JSON.parse(localStorage.getItem(ACTIVE_REPO_KEY)) ?? null
  } catch {
    return null
  }
}

// Shared app state: GitHub connection, active repository and analysis history.
export const AppProvider = ({ children }) => {
  // ---- GitHub connection
  const [token, setToken] = useState(getGitHubToken)
  const github = useApiGet("/github/status", {}, token)

  const connect = useCallback((newToken) => {
    setGitHubToken(newToken)
    setToken(newToken)
  }, [])

  const disconnect = useCallback(() => {
    clearGitHubToken()
    setToken(null)
  }, [])

  // ---- Active repository (last opened), shown in the navbar
  const [activeRepo, setActiveRepoState] = useState(loadActiveRepo)

  const setActiveRepo = useCallback((repo) => {
    const slim = repo ? { owner: repo.owner, name: repo.name, full_name: repo.full_name } : null
    setActiveRepoState(slim)
    try {
      localStorage.setItem(ACTIVE_REPO_KEY, JSON.stringify(slim))
    } catch {
      // ignore
    }
  }, [])

  // ---- Analysis history (every run, newest first)
  const [runs, setRuns] = useState([])
  const [historyState, setHistoryState] = useState({ loading: true, error: "", waiting: false })
  const [reloadTick, setReloadTick] = useState(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let retryTimer

    fetchHistory()
      .then((records) => {
        if (cancelled) return
        // Keep anything added while the request was in flight.
        setRuns((prev) => {
          const known = new Set(records.map((r) => r.analysisId))
          return [...prev.filter((r) => r.analysisId == null || !known.has(r.analysisId)), ...records]
            .sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt))
        })
        setHistoryState({ loading: false, error: "", waiting: false })
      })
      .catch((err) => {
        if (cancelled) return
        // Backend not reachable yet (e.g. still starting): keep retrying quietly.
        const unreachable = !err.response
        setHistoryState({
          loading: false,
          waiting: unreachable,
          error: unreachable
            ? "Waiting for the backend to start… retrying automatically."
            : `Could not load analysis history: ${errorMessage(err)}`,
        })
        retryTimer = setTimeout(() => setAttempt((a) => a + 1), Math.min(15000, 2000 * 2 ** Math.min(attempt, 3)))
      })

    return () => {
      cancelled = true
      clearTimeout(retryTimer)
    }
  }, [reloadTick, attempt])

  // Refresh when the user comes back to the tab.
  useEffect(() => {
    const onFocus = () => setReloadTick((t) => t + 1)
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [])

  const addRun = useCallback((record) => setRuns((prev) => [record, ...prev]), [])

  const updateRun = useCallback(
    (record) =>
      setRuns((prev) => prev.map((r) => (r.analysisId === record.analysisId ? record : r))),
    [],
  )

  const removeRun = useCallback(
    (analysisId) => setRuns((prev) => prev.filter((r) => r.analysisId !== analysisId)),
    [],
  )

  const value = useMemo(
    () => ({
      token,
      github,
      connect,
      disconnect,
      activeRepo,
      setActiveRepo,
      runs,
      latest: latestPerPr(runs),
      historyLoading: historyState.loading,
      historyError: historyState.error,
      historyWaiting: historyState.waiting,
      reloadHistory: () => setReloadTick((t) => t + 1),
      addRun,
      updateRun,
      removeRun,
    }),
    [token, github, connect, disconnect, activeRepo, setActiveRepo, runs, historyState, addRun, updateRun, removeRun],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useApp = () => useContext(AppContext)
