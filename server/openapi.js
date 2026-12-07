import { maxQueryLength } from './opportunity-search.js'

const string = { type: 'string' }
const boolean = { type: 'boolean' }
const integer = { type: 'integer' }
const nonnegative = { ...integer, minimum: 0 }
const clock = { ...string, format: 'date-time' }
const date = { ...string, format: 'date' }
const uri = { ...string, format: 'uri' }
const email = { ...string, format: 'email', example: 'pesquisador@example.test' }
const name = { ...string, minLength: 1, maxLength: 120 }
const password = { ...string, format: 'password', maxLength: 128 }
const newPassword = { ...password, minLength: 14 }
const token = { ...string, pattern: '^[a-f0-9]{64}$' }
const query = { ...string, maxLength: maxQueryLength, example: '("engenharia de dados" OU interoperabilidade) -bolsa' }
const choice = (...values) => ({ ...string, enum: values })
const nullable = schema => ({ ...schema, nullable: true })
const array = items => ({ type: 'array', items })
const dictionary = additionalProperties => ({ type: 'object', additionalProperties })
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, ...(required.length > 0 && { required }) })
const ref = name => ({ $ref: '#/components/schemas/' + name })
const canonicalId = { ...string, pattern: '^opp-[a-f0-9]{32}$' }
const uuid = { ...string, format: 'uuid' }

const sourceInfo = { id: string, name: string, url: uri }
const portal = object({ ...sourceInfo, syncedAt: nullable(clock) })
const source = object({ ...sourceInfo, syncedAt: nullable(clock), portals: array(portal) },
  [...Object.keys(sourceInfo), 'syncedAt'])
const link = object({ label: string, url: uri })
const user = object({
  id: integer, login: email, name, role: choice('admin', 'researcher'),
  sourceIds: nullable(array(string)), disabled: boolean, pending: boolean,
})
const legacyItem = {
  id: string, code: string, title: string, objective: string, statusLabel: string, deadline: string,
  submissionsOpen: boolean, url: uri,
}
const origin = object({
  collectorId: string, externalId: string, sourceId: string, sourceName: string, portalName: string,
  legacyId: string, canLoadDetails: boolean, capturedAt: clock, attributes: dictionary({}), reportedDeadline: nullable(string),
}, ['collectorId', 'externalId', 'sourceId', 'sourceName', 'legacyId', 'canLoadDetails', 'capturedAt'])
const canonicalItem = object({
  ...legacyItem, id: canonicalId, sourceId: string, sourceIds: array(string), origins: array(origin),
  portalName: string, description: nullable(string), details: dictionary({}),
  links: array(object({ label: string, url: uri, type: string }, ['label', 'url'])),
  detailOrigin: origin, participation: object({ regime: choice('continuous', 'scheduled', 'unknown'), conflict: boolean }),
  publishedStatus: string, timeline: array(object({ type: string, label: string, start: string, end: string,
    precision: string, status: string, url: uri }, ['type'])), scheduleSource: nullable(string),
}, [...Object.keys(legacyItem), 'sourceId', 'sourceIds', 'origins', 'timeline', 'participation'])
const catalog = object({ syncedAt: nullable(clock), sources: array(ref('Source')), items: array({
  anyOf: [ref('CatalogOpportunity'), ref('LegacyOpportunity')],
}) })
const sourceCatalog = object({ ...source.properties, items: catalog.properties.items, coverage: string,
  diagnostics: dictionary({}), canLoadDetails: boolean }, [...source.required, 'items'])
const failedSources = array(object({ id: string, name: string }))
const sourceExample = {
  id: 'finep', name: 'Finep', url: 'https://example.test/finep', syncedAt: '2026-12-04T01:00:00Z', portals: [],
}
const review = { decision: choice('review', 'prioritize', 'watch', 'dismiss'), effort: choice('unset', 'low', 'medium', 'high'),
  note: { ...string, maxLength: 500 } }
const checkpoint = object({
  status: choice('open', 'unknown', 'cancelled', 'suspended', 'upcoming', 'inProgress', 'closed'),
  deadline: nullable(string),
})
const health = {
  day: date, lastCompletedNight: nullable(date), status: choice('complete', 'incomplete', 'waiting'),
  collection: choice('complete', 'partial', 'waiting'), email: choice('unconfigured', 'pending', 'accepted', 'idle', 'uncertain'),
}

const schemas = {
  Error: object({ error: string }),
  ApiError: object({ code: choice('invalid_parameters', 'invalid_query', 'invalid_source', 'source_not_allowed',
    'invalid_token', 'not_found', 'method_not_allowed'), error: string }),
  Ok: object({ ok: { ...boolean, enum: [true] } }),
  MailAccepted: object({ ok: { ...boolean, enum: [true] }, expiresAt: clock }, ['ok']),
  User: user,
  Session: object({ user: nullable(user) }),
  Users: object({ users: array(ref('User')) }),
  InvitationList: object({ invitations: array(object({ email, name, expiresAt: clock })) }),
  TokenStatus: object({ expiresAt: nullable(clock) }),
  IssuedToken: object({ token, expiresAt: clock }),
  Source: source,
  ApiSource: object(source.properties),
  Opportunity: object({
    id: string, sourceId: string, sourceName: string, portalId: nullable(string), portalName: nullable(string),
    title: string, code: string, objective: string, statusLabel: string, open: boolean,
    deadline: nullable(string), deadlineDay: nullable(date), url: uri, details: dictionary({}), links: array(link),
  }),
  SearchResults: object({
    asOf: clock, page: integer, limit: integer, total: nonnegative, nextPage: nullable(integer),
    sources: array(ref('ApiSource')), items: array(ref('Opportunity')),
  }),
  LegacyOpportunity: object({ ...legacyItem, sourceId: string, portalId: string, portalName: string,
    details: dictionary({}), links: array(link) }, Object.keys(legacyItem)),
  CatalogOpportunity: canonicalItem,
  Catalog: catalog,
  SourceCatalog: sourceCatalog,
  SyncResult: { anyOf: [
    object({ updated: nonnegative, updatedSourceIds: array(string), failedSources }),
    object({ ...catalog.properties, failedSources }),
    object({ ...sourceCatalog.properties, failedSources }, [...sourceCatalog.required, 'failedSources']),
  ] },
  Backup: object({ version: { ...integer, enum: [2] }, sources: dictionary(object({
    ...sourceInfo, syncedAt: clock, items: array(ref('LegacyOpportunity')), records: {},
  }, [...Object.keys(sourceInfo), 'syncedAt', 'items'])), opportunityIdentity: object({
    version: integer, entries: dictionary({}), redirects: dictionary(string),
  }, ['version', 'entries', 'redirects']) }),
  Alert: object({ id: uuid, query, sourceId: string, openOnly: boolean }),
  Review: object(review, ['decision', 'effort']),
  Analysis: object({
    catalog: ref('Catalog'), query, reviews: dictionary(ref('Review')), queries: array(query),
    monitors: dictionary(checkpoint), unavailable: array(object({ id: canonicalId, ...review }, ['id', 'decision', 'effort'])),
    batch: object({ day: date, total: nonnegative }),
  }, ['catalog', 'query', 'reviews']),
  NightlyHealth: object(health),
  NightlyEvents: object({ ...health, events: array(object({ at: clock, event: string, detail: dictionary({}) })) }),
}

const errorText = {
  400: 'Parâmetro, formato ou regra de validação inválida.', 401: 'Sessão ou token inválido, ausente ou expirado.',
  403: 'Origem, conta, fonte ou permissão não autorizada.', 404: 'Recurso não encontrado.',
  409: 'Conflito com o estado atual do recurso.', 413: 'Corpo acima do limite de 8 KiB.',
  415: 'Use Content-Type application/json.', 429: 'Limite temporário de requisições.',
  500: 'Falha interna ao processar a solicitação.', 502: 'Falha no portal de origem ou no serviço de envio de e-mail.',
  503: 'Transporte SMTP indisponível.',
}
const cookie = [{ session: [] }]
const bearer = [{ bearer: [] }]
const content = schema => ({ 'application/json': { schema: typeof schema === 'string' ? ref(schema) : schema } })
const param = (name, schema, description, location = 'query') => ({
  name, in: location, description, schema, ...(location === 'path' && { required: true }),
})
const routeParam = (name, schema, description) => param(name, schema, description, 'path')
const body = (properties, required) => object(properties, required)
const flag = (name, description) => param(name, choice('1'), description)
const sourceId = routeParam('sourceId', string, 'ID público do portal ou grupo de portais.')
const opportunityId = routeParam('opportunityId', canonicalId, 'ID canônico retornado pelo catálogo de Análises.')
const explore = flag('explore', 'Permite consultar uma aba de fonte fora do perfil, sem alterar as preferências.')
const canonical = param('view', choice('opportunities'), 'Retorna Oportunidades canônicas com origens e cronograma.')
const analysisSource = param('source', string, 'Limita o catálogo às oportunidades desta fonte do perfil.')

function operation(tag, summary, options = {}) {
  const { description, access = cookie, status = 200, response = 'Ok', input, parameters,
    errors = [], headers, bodyExample, responseExample, errorSchemas = {} } = options
  const errorStatuses = new Set([...errors, ...(access.length ? [401] : []), ...(input ? [400, 413, 415] : []), 500])
  const responses = Object.fromEntries([...errorStatuses].sort().map(code => [code, {
    description: errorText[code], content: content(errorSchemas[code] ?? (access === bearer && code !== 500 ? 'ApiError' : 'Error')),
    ...(code === 429 && { headers: { 'Retry-After': { description: 'Segundos até tentar novamente.', schema: integer } } }),
    ...(code === 401 && access === bearer && { headers: { 'WWW-Authenticate': { schema: string } } }),
  }]))
  responses[status] = {
    description: status === 204 ? 'Operação concluída sem corpo.' : status === 202 ? 'Solicitação aceita.' : 'Operação concluída.',
    ...(status !== 204 && { content: { 'application/json': {
      ...content(response)['application/json'], ...(responseExample && { example: responseExample }),
    } } }), ...(headers && { headers }),
  }
  return { tags: [tag], summary, security: access, responses, ...(description && { description }),
    ...(parameters && { parameters }),
    ...(input && { requestBody: { required: true, content: { 'application/json': {
      schema: input, ...(bodyExample && { example: bodyExample }),
    } } } }),
  }
}

const integrations = 'Integrações v1'
const account = 'Conta e sessão'
const admin = 'Administração'
const catalogTag = 'Catálogo e coleta'
const analysisTag = 'Análises'
const alerts = 'Alertas e operação'

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Radar de Oportunidades',
    version: '1.0.0',
    description: 'Consulte oportunidades, fontes, análises e alertas.\n\n' +
      'Para integrações, selecione as fontes no perfil, emita o token com PUT /api/profile/api-token e use **Authorize** nas rotas **Integrações v1**. O token vale 90 dias.\n\n' +
      'As demais rotas servem à interface e usam a sessão da mesma origem. Entre no Radar em outra aba ou execute o login abaixo para o navegador receber o cookie HttpOnly. Os endpoints administrativos exigem uma conta administradora. ' +
      'Ações como sincronizar fontes, alterar contas, emitir tokens ou criar alertas afetam os dados da instalação em uso.\n\n' +
      'Para uma consulta rápida, experimente `("engenharia de dados" OU interoperabilidade) -bolsa` com `availability=open`.',
  },
  servers: [{ url: '/', description: 'Instalação que serve esta documentação' }],
  tags: [
    { name: integrations, description: 'Interface versionada e somente leitura para automação e integrações.' },
    { name: account, description: 'Autenticação, perfil, recuperação e ciclo de vida de tokens.' },
    { name: catalogTag, description: 'Catálogo consumido pela interface, detalhes, atualização e exportação.' },
    { name: analysisTag, description: 'Buscas salvas, carteira e acompanhamento.' },
    { name: alerts, description: 'Regras de notificação e saúde da rotina noturna.' },
    { name: admin, description: 'Gestão de usuários, convites e diagnóstico administrativo.' },
  ],
  components: { schemas, securitySchemes: {
    bearer: { type: 'http', scheme: 'bearer', description: 'Token hexadecimal de 64 caracteres, emitido pela rota PUT /api/profile/api-token. Cole o valor sem o prefixo Bearer.' },
    session: { type: 'apiKey', in: 'cookie', name: 'radar_session',
      description: 'Cookie HttpOnly enviado pelo navegador após login. O Swagger usa a sessão existente na mesma origem.' },
  } },
  paths: {
    '/api/v1/sources': { get: operation(integrations, 'Listar fontes autorizadas', {
      access: bearer, response: object({ sources: array(ref('ApiSource')) }), responseExample: { sources: [sourceExample] },
      description: 'Retorna as fontes selecionadas no perfil, inclusive quando syncedAt é nulo. Para Petrobras, consulte também a data de atualização de cada portal.',
    }) },
    '/api/v1/opportunities': { get: operation(integrations, 'Buscar oportunidades', {
      access: bearer, response: 'SearchResults', errors: [400, 403],
      responseExample: {
        asOf: '2026-12-05T13:00:00Z', page: 1, limit: 25, total: 1, nextPage: null, sources: [sourceExample],
        items: [{ id: 'chamada-123', sourceId: 'finep', sourceName: 'Finep', portalId: null, portalName: null,
          title: 'Chamada para plataformas de dados', code: '123/2026', objective: 'Apoiar projetos de pesquisa aplicada.',
          statusLabel: 'Inscrições abertas', open: true, deadline: '2027-02-22', deadlineDay: '2027-02-22',
          url: 'https://example.test/chamadas/123', details: { 'Público': 'ICTs' },
          links: [{ label: 'Edital', url: 'https://example.test/chamadas/123.pdf' }] }],
      },
      description: 'Pesquisa o catálogo salvo. Use aspas, E, OU, negação, parênteses ou campos como fonte:, título:, código: e status:. ' +
        'A disponibilidade é calculada no instante asOf. O limite de prazo usa a data de Brasília e, quando informado, exclui itens sem prazo. ' +
        'Siga nextPage até null. Identifique itens pelo par sourceId e id. Confirme condições e prazos no portal oficial.',
      parameters: [
        param('q', query, 'Expressão de busca.'),
        { ...param('source', array(string), 'IDs das fontes do perfil. Repita source para incluir várias.'), style: 'form', explode: true },
        param('availability', { ...choice('open', 'closed', 'all'), default: 'open' }, 'Disponibilidade para receber propostas. closed inclui os demais estados.'),
        param('deadlineFrom', date, 'Primeiro dia do intervalo, inclusive.'),
        param('deadlineTo', date, 'Último dia do intervalo, inclusive.'),
        param('page', { ...integer, minimum: 1, default: 1 }, 'Página, a partir de 1.'),
        param('limit', { ...integer, minimum: 1, maximum: 100, default: 25 }, 'Resultados por página.'),
      ],
    }) },
    '/api/session': {
      get: operation(account, 'Consultar a sessão atual', { access: [], response: 'Session', description: 'user é null quando não há sessão.' }),
      post: operation(account, 'Entrar na aplicação', { access: [], input: body({ login: email, password }), response: 'Session',
        errors: [401, 403, 429], headers: { 'Set-Cookie': { schema: string, description: 'Sessão HttpOnly. Secure quando configurado.' } } }),
      delete: operation(account, 'Encerrar a sessão', { access: [], response: 'Session', errors: [403],
        headers: { 'Set-Cookie': { schema: string, description: 'Expira o cookie da sessão.' } } }),
    },
    '/api/recovery': { post: operation(account, 'Pedir link de recuperação', {
      access: [], status: 202, input: body({ email }), errors: [403, 429, 503],
      description: 'A resposta aceita o pedido sem revelar se o endereço pertence a uma conta.',
    }) },
    '/api/recovery/reset': { post: operation(account, 'Redefinir a senha pelo link', {
      access: [], input: body({ token, password: newPassword }), errors: [403],
    }) },
    '/api/registration': { post: operation(account, 'Solicitar cadastro para aprovação', {
      access: [], status: 202, input: body({ email, name, password: newPassword }), errors: [403, 429],
    }) },
    '/api/invitations/accept': { post: operation(account, 'Aceitar convite e definir senha', {
      access: [], input: body({ token, password: newPassword }), errors: [403],
    }) },
    '/api/profile': { put: operation(account, 'Editar o nome do perfil', { input: body({ name }), response: 'Session', errors: [403] }) },
    '/api/profile/email': { put: operation(account, 'Solicitar mudança de e-mail', {
      input: body({ email, password }), status: 202, response: 'MailAccepted', errors: [403, 409, 502, 503],
    }) },
    '/api/profile/email/confirm': { post: operation(account, 'Confirmar o novo e-mail pelo link', {
      access: [], input: body({ token }), errors: [403],
    }) },
    '/api/profile/sources': { put: operation(account, 'Salvar as fontes do perfil', {
      input: body({ sourceIds: { ...array(string), minItems: 1, example: ['cnpq', 'finep'] } }), response: 'Session', errors: [403],
    }) },
    '/api/profile/password': { put: operation(account, 'Alterar a senha autenticada', {
      input: body({ oldPassword: password, password: newPassword }), errors: [403],
    }) },
    '/api/profile/api-token': {
      get: operation(account, 'Consultar validade do token', { response: 'TokenStatus' }),
      put: operation(account, 'Emitir ou substituir o token de integração', {
        response: 'IssuedToken', errors: [403],
        description: 'O novo token é exibido uma vez e invalida imediatamente o anterior. Tem validade de 90 dias.',
      }),
      delete: operation(account, 'Revogar token de integração', { status: 204, errors: [403] }),
    },
    '/api/sources': { get: operation(catalogTag, 'Listar fontes da interface', {
      response: array(object(sourceInfo)), parameters: [flag('all', 'Lista todas as fontes conhecidas para as abas do Radar e para Preferências.')],
    }) },
    '/api/opportunities': { get: operation(catalogTag, 'Consultar catálogo do perfil', {
      response: 'Catalog', errors: [403], parameters: [canonical, analysisSource],
      description: 'Use view=opportunities para a projeção canônica. O filtro source vale nessa projeção.',
    }) },
    '/api/sources/{sourceId}': { get: operation(catalogTag, 'Consultar catálogo de uma fonte', {
      response: 'SourceCatalog', errors: [403, 404], parameters: [sourceId, explore, canonical],
    }) },
    '/api/sources/{sourceId}/details': { get: operation(catalogTag, 'Consultar detalhes adicionais no portal', {
      response: object({ details: nullable(object({ objective: string, fields: dictionary({}), links: array(link) }, [])) }),
      errors: [403, 404, 502], parameters: [sourceId, explore, { ...param('item', string, 'ID da publicação no portal. Para itens canônicos, use detailOrigin.legacyId.'), required: true }],
    }) },
    '/api/sync': { post: operation(catalogTag, 'Atualizar as fontes do perfil', {
      response: 'SyncResult', errors: [400, 403, 502], errorSchemas: { 502: object({ error: string, failedSources }) },
      parameters: [canonical, flag('summary', 'Retorna somente contagem, IDs atualizados e fontes com falha.')],
      description: 'Atualiza o catálogo a partir dos portais. A última cópia válida é mantida para as fontes que falharem.',
    }) },
    '/api/sources/{sourceId}/sync': { post: operation(catalogTag, 'Atualizar uma fonte', {
      response: 'SyncResult', errors: [403, 404, 502], errorSchemas: { 502: object({ error: string, failedSources }) }, parameters: [sourceId, explore, canonical],
    }) },
    '/api/backup': { get: operation(catalogTag, 'Exportar catálogo do perfil em JSON', {
      response: 'Backup', errors: [404], headers: { 'Content-Disposition': { schema: string, example: 'attachment; filename="radar-oportunidades.json"' } },
      description: 'Exporta dados de oportunidades e identidade. Para backup de contas, use o procedimento de operação do servidor.',
    }) },
    '/api/analysis': { get: operation(analysisTag, 'Consultar buscas, carteira ou lote de alerta', {
      response: 'Analysis', errors: [400, 403, 404], parameters: [analysisSource,
        flag('portfolio', 'Exibe as oportunidades priorizadas ou acompanhadas, incluindo fontes exploradas fora do perfil.'),
        param('decision', choice('prioritize', 'watch', 'dismiss'), 'Com portfolio=1, limita a carteira à decisão selecionada.'),
        param('batch', uuid, 'ID de um lote notificado do próprio usuário. Tem precedência sobre portfolio.')],
      headers: { 'Server-Timing': { schema: string, description: 'Tempo de processamento do catálogo.' } },
    }) },
    '/api/analysis/area': { put: operation(analysisTag, 'Salvar busca da minha área', {
      response: object({ query, queries: array(query) }), input: body({ query }), errors: [403],
    }) },
    '/api/analysis/reviews': { get: operation(analysisTag, 'Listar decisões de triagem da conta', {
      response: object({ decisions: dictionary(choice('prioritize', 'watch', 'dismiss')) }),
      description: 'Retorna as decisões de priorização, acompanhamento e descarte por ID canônico da oportunidade.',
    }) },
    '/api/analysis/reviews/{opportunityId}': {
      put: operation(analysisTag, 'Adicionar uma oportunidade às acompanhadas', {
        response: 'Review', errors: [403, 404], parameters: [opportunityId, analysisSource, explore],
        description: 'Salva Acompanhar na conta da sessão. Preserva a prioridade, o esforço e a próxima ação já salvos.',
      }),
      patch: operation(analysisTag, 'Atualizar decisão, esforço ou próxima ação', {
        response: 'Review', input: { ...body(review, []), minProperties: 1 },
        bodyExample: { decision: 'watch', effort: 'medium', note: 'Conferir elegibilidade no edital.' },
        errors: [403, 404], parameters: [opportunityId, analysisSource, explore],
      }),
      delete: operation(analysisTag, 'Limpar a triagem de uma oportunidade', {
        response: 'Review', errors: [403], parameters: [opportunityId, analysisSource],
      }),
    },
    '/api/analysis/monitors/{opportunityId}': { put: operation(analysisTag, 'Ativar ou desativar acompanhamento', {
      response: object({ checkpoint: nullable(checkpoint) }), input: body({ enabled: boolean }),
      errors: [403, 404], parameters: [opportunityId, analysisSource, explore],
    }) },
    '/api/alerts': {
      get: operation(alerts, 'Listar alertas e disponibilidade de e-mail', { response: object({ alerts: array(ref('Alert')), emailEnabled: boolean }) }),
      post: operation(alerts, 'Salvar uma busca como alerta', {
        input: body({ query, sourceId: { ...string, default: '', description: 'Use vazio para todas as fontes do perfil.' },
          openOnly: { ...boolean, default: true } }, ['query']),
        response: object({ alert: ref('Alert') }), errors: [403, 409],
        description: 'Até 10 regras por conta. O envio de novidades depende da coleta, do histórico e da configuração de e-mail.',
      }),
    },
    '/api/alerts/{alertId}': { delete: operation(alerts, 'Remover alerta da própria conta', {
      errors: [403], parameters: [routeParam('alertId', uuid, 'ID retornado na lista de alertas.')],
    }) },
    '/api/source-follows': { get: operation(alerts, 'Listar fontes seguidas pela conta', {
      response: object({ sourceIds: array(string) }),
    }) },
    '/api/source-follows/{sourceId}': {
      put: operation(alerts, 'Seguir uma fonte', {
        errors: [403, 404], parameters: [sourceId],
        description: 'Inclui novas oportunidades da fonte nos próximos alertas noturnos. Qualquer fonte do Radar pode ser seguida. Repetir a operação preserva a data original.',
      }),
      delete: operation(alerts, 'Deixar de seguir uma fonte', { parameters: [sourceId] }),
    },
    '/health/nightly': { get: operation(alerts, 'Consultar saúde da rotina noturna', {
      access: [], response: 'NightlyHealth', description: 'Estado do dia em America/Sao_Paulo e última rodada concluída. accepted indica aceite pelo serviço de e-mail.',
    }) },
    '/api/admin/nightly': { get: operation(admin, 'Consultar eventos da rotina noturna', {
      response: 'NightlyEvents', errors: [400, 403], parameters: [param('day', date, 'Data da rodada em Brasília. O padrão é o dia corrente.')],
    }) },
    '/api/admin/users': {
      get: operation(admin, 'Listar usuários', { response: 'Users', errors: [403] }),
      post: operation(admin, 'Criar uma conta de pesquisador', {
        input: body({ email, name }), status: 201, response: object({ login: email, password }),
        errors: [403, 409], description: 'A senha inicial é retornada uma vez. A conta é criada com permissão de pesquisador.',
      }),
    },
    '/api/admin/users/{userId}': { patch: operation(admin, 'Alterar o acesso de uma conta', {
      input: body({ action: choice('approve', 'promote', 'demote', 'disable', 'enable') }),
      response: 'Users', errors: [403], parameters: [routeParam('userId', integer, 'ID numérico de uma conta.')],
    }) },
    '/api/admin/invitations': {
      get: operation(admin, 'Listar convites ativos', { response: 'InvitationList', errors: [403] }),
      post: operation(admin, 'Enviar ou reenviar convite', {
        input: body({ email, name }), status: 202, response: 'MailAccepted', errors: [403, 409, 502, 503],
        description: 'O link vale 72 horas. Reenviar substitui o convite anterior.',
      }),
      delete: operation(admin, 'Cancelar convite', { input: body({ email }), response: 'InvitationList', errors: [403, 404] }),
    },
  },
}

for (const [path, operations] of Object.entries(openapi.paths)) {
  const resource = path.match(/[a-zA-Z0-9]+/g).map(part => part[0].toUpperCase() + part.slice(1)).join('')
  for (const [method, route] of Object.entries(operations)) route.operationId = method + resource
}
