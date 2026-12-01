export async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  const data = await response.json()
  if (!response.ok) {
    if (response.status === 401 && path !== 'session') window.dispatchEvent(new Event('radar-session-ended'))
    const error = new Error(data.error || 'Falha ao consultar a fonte.')
    error.failedSources = data.failedSources
    throw error
  }
  return data
}
