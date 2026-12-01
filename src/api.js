export async function api(path, method = 'GET') {
  const response = await fetch('/api/' + path, { method })
  const data = await response.json()
  if (!response.ok) {
    const error = new Error(data.error || 'Falha ao consultar a fonte.')
    error.failedSources = data.failedSources
    throw error
  }
  return data
}
