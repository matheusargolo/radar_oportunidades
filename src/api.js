export async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  if (response.status === 401 && path !== 'session') {
    window.dispatchEvent(new Event('radar-session-ended'))
  }
  let data
  try {
    data = await response.json()
  } catch {
    const unavailable = [502, 503, 504].includes(response.status)
    throw new Error(unavailable
      ? 'O Radar ficou temporariamente indisponível. Tente novamente em instantes.'
      : 'O Radar recebeu uma resposta inesperada. Tente novamente.')
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Falha ao consultar a fonte.')
    error.failedSources = data.failedSources
    throw error
  }
  return data
}
