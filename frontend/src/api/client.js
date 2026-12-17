import axios from "axios"
import { getGitHubToken } from "../utils/githubToken"

// Override with VITE_API_URL in frontend/.env for other environments.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000",
})

// Attach the user's GitHub token (if connected) unless the caller set one explicitly.
api.interceptors.request.use((config) => {
  const token = getGitHubToken()
  if (token && !config.headers["X-GitHub-Token"]) {
    config.headers["X-GitHub-Token"] = token
  }
  return config
})

export const errorMessage = (err) => {
  const detail = err?.response?.data?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg
  if (err?.request && !err?.response) {
    return "Cannot reach the backend. Is it running on http://127.0.0.1:8000?"
  }
  return err?.message ?? "Something went wrong"
}

export default api
