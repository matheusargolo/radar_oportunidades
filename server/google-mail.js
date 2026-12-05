const deployment = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/

function deliveryError(message, responseCode) {
  return Object.assign(new Error(message), { responseCode })
}

export function googleMailTransport(url, key) {
  if (!deployment.test(url) || !/^[a-f0-9]{64}$/.test(key)) {
    throw new Error('Confira a URL pública do Apps Script e a chave de envio do Radar.')
  }
  return {
    async sendMail({ to, subject, text, html }) {
      const signal = AbortSignal.timeout(25_000)
      let response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'manual', signal,
        body: JSON.stringify({ key, to, subject, text, html }),
      })
      if ([302, 303].includes(response.status)) {
        const redirect = new URL(response.headers.get('Location') ?? '', url)
        await response.body?.cancel()
        if (redirect.origin === 'https://accounts.google.com') {
          throw deliveryError('Publique o Apps Script com acesso Anyone.', 550)
        }
        if (redirect.origin !== 'https://script.googleusercontent.com' || redirect.username || redirect.password) {
          throw new Error('O Apps Script redirecionou para um destino inesperado.')
        }
        // O Google devolve a resposta da execução em uma URL temporária, consultada via GET.
        response = await fetch(redirect, { redirect: 'error', signal })
      }
      if ([401, 403, 404].includes(response.status)) {
        await response.body?.cancel()
        throw deliveryError('Confira se o Apps Script está publicado e acessível.', 550)
      }
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
        await response.body?.cancel()
        throw new Error('O Google não confirmou se o e-mail foi enviado.')
      }
      const result = await response.json()
      if (result.ok === true) return
      if (result.error === 'quota') throw deliveryError('Cota diária de e-mails do Gmail atingida.', 452)
      if (result.error === 'denied') throw deliveryError('A chave do Apps Script não confere.', 550)
      if (result.error === 'invalid') throw deliveryError('O Apps Script recusou os dados da mensagem.', 550)
      throw new Error('O Google não confirmou se o e-mail foi enviado.')
    },
  }
}
