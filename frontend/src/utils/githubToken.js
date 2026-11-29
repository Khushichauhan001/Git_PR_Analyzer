// The user's GitHub personal access token lives only in this browser and is
// sent to our backend with each request (X-GitHub-Token). The server never stores it.
const KEY = "riskai.githubToken"

export const getGitHubToken = () => {
  try {
    return localStorage.getItem(KEY) || null
  } catch {
    return null
  }
}

export const setGitHubToken = (token) => {
  try {
    localStorage.setItem(KEY, token)
  } catch {
    // storage blocked — token works for this page load only via state
  }
}

export const clearGitHubToken = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
