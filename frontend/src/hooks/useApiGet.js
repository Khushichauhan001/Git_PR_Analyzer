import { useEffect, useState } from "react"
import api, { errorMessage } from "../api/client"

// GET `url` with `params`; refetches when url, params or `token` change.
// Pass url = null to skip. `reload()` refetches the same request.
const useApiGet = (url, params = {}, token = null) => {
  const [tick, setTick] = useState(0)
  const key = url ? JSON.stringify([url, params, token, tick]) : null
  const [state, setState] = useState({ key: null, data: null, error: "" })

  useEffect(() => {
    if (!key) return
    let cancelled = false
    const [requestUrl, requestParams] = JSON.parse(key)

    api
      .get(requestUrl, { params: requestParams })
      .then((res) => {
        if (!cancelled) setState({ key, data: res.data, error: "" })
      })
      .catch((err) => {
        if (!cancelled) setState({ key, data: null, error: errorMessage(err) })
      })

    return () => {
      cancelled = true
    }
  }, [key])

  const current = state.key === key

  return {
    data: current ? state.data : null,
    error: current ? state.error : "",
    loading: key !== null && !current,
    reload: () => setTick((t) => t + 1),
  }
}

export default useApiGet
