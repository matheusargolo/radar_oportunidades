# API de oportunidades v1

Use a API de leitura para integrar o Radar a outro sistema. Todas as datas usam ISO 8601. As consultas leem o catálogo já coletado das fontes selecionadas em **Preferências**. Use **Atualizar minhas fontes** no Radar quando precisar atualizar o catálogo.

| Ambiente | URL base |
| --- | --- |
| Produção | `https://radar-oportunidades.duckdns.org` |
| Servidor próprio, via loopback | `http://127.0.0.1:3000` |
| Desenvolvimento com `npm start` | `http://localhost:3000` |

Para integrações externas, use a URL de produção. [Guia de operação](operacao-alertas.md)

A [documentação interativa Swagger](https://radar-oportunidades.duckdns.org/api/docs) cobre todas as rotas da aplicação. A especificação para importar em ferramentas e gerar clientes está em [OpenAPI JSON](https://radar-oportunidades.duckdns.org/api/openapi.json). Nesta página, o foco é a API estável de leitura para integrações.

## Testar no Swagger

1. Entre no Radar no mesmo navegador e selecione as fontes em **Preferências**.
2. Em **Conta e sessão**, expanda `PUT /api/profile/api-token`, clique em **Try it out** e depois em **Execute**. Copie o campo `token`. Se já usa um token em uma integração, reaproveite-o para evitar interromper essa integração.
3. Clique em **Authorize** e cole o valor no campo **bearer**. Em **Integrações v1**, execute `GET /api/v1/sources` para conferir a cobertura ou `GET /api/v1/opportunities` para pesquisar.
4. As rotas da interface usam a sessão do navegador e as de administração exigem perfil administrador. No Swagger, operações de escrita afetam a instalação que está aberta.

O [tutorial na aplicação](https://radar-oportunidades.duckdns.org/#tutorial/api) também descreve esse fluxo. Para autenticar por script, use o exemplo abaixo.

## Configurar o acesso por script

Entre em uma conta ativa e selecione as fontes em **Preferências**. Cada conta tem um token de integração válido por **90 dias**. Para gerar o token, faça login em `POST /api/session` com `{"login":"…","password":"…"}` e use o cookie de sessão para chamar `PUT /api/profile/api-token`. A resposta JSON contém `token` e `expiresAt`. O servidor guarda o hash e entrega o token em texto apenas na emissão.

Exemplo em PowerShell. Informe a senha no prompt, sem colocá-la no histórico do terminal.

```powershell
$radarBase = 'https://radar-oportunidades.duckdns.org'
$radarLogin = Read-Host 'E-mail do Radar'
$radarSecret = Read-Host 'Senha do Radar' -AsSecureString
$radarCredentials = @{
    login = $radarLogin
    password = [System.Net.NetworkCredential]::new('', $radarSecret).Password
} | ConvertTo-Json -Compress
try {
    Invoke-RestMethod -Method Post -Uri "$radarBase/api/session" -ContentType 'application/json' -Body $radarCredentials -SessionVariable radarSession -ErrorAction Stop | Out-Null
    $radarIssued = Invoke-RestMethod -Method Put -Uri "$radarBase/api/profile/api-token" -WebSession $radarSession -ErrorAction Stop
    $env:RADAR_API_TOKEN = $radarIssued.token
    $radarIssued.expiresAt
} finally {
    Remove-Variable -Name radarSecret,radarCredentials -ErrorAction SilentlyContinue
}
```

O exemplo guarda o token no ambiente do processo atual. Configure `RADAR_API_TOKEN` como segredo no sistema que fará as consultas e envie-o em `Authorization: Bearer <token>`. Mantenha esse cabeçalho fora dos logs.

| Operação com cookie de sessão | Resultado |
| --- | --- |
| `GET /api/profile/api-token` | `200` com `expiresAt` em UTC ou `null` quando não houver token válido |
| `PUT /api/profile/api-token` | `200` com novo token e validade. A emissão substitui imediatamente o token anterior |
| `DELETE /api/profile/api-token` | `204` sem corpo. Revoga o token da conta |

A alteração ou recuperação de senha, a confirmação de troca de e-mail e a suspensão da conta revogam o token. O encerramento da sessão do navegador permite que a integração continue funcionando. As alterações nas fontes do perfil passam a valer na consulta seguinte.

## Listar fontes

`GET /api/v1/sources`

```powershell
$radarHeaders = @{ Authorization = "Bearer $env:RADAR_API_TOKEN" }
Invoke-RestMethod -Uri "$radarBase/api/v1/sources" -Headers $radarHeaders
```

A resposta é um objeto com a lista `sources`. Cada fonte traz `id`, `name`, `url`, `syncedAt` e `portals`. Use o `id` no filtro `source`. Uma fonte com `syncedAt: null` ainda está sem cópia. Uma fonte agregada, como Petrobras, também tem a lista de portais com seus próprios `id`, `name`, `url` e `syncedAt`.

## Buscar oportunidades

`GET /api/v1/opportunities`

| Parâmetro | Como usar |
| --- | --- |
| `q` | Busca opcional de até 300 caracteres. Aceita frases entre aspas, `E` ou `AND`, `OU` ou `OR`, negação com `-`, `NÃO` ou `NOT`, grupos entre parênteses e os campos `fonte:`, `título:`, `código:` e `status:`. |
| `source` | ID de uma fonte do perfil. Repita para consultar várias, como `source=petrobras&source=finep`. O padrão inclui todas as fontes do perfil. |
| `availability` | `open` para oportunidades que aceitam propostas, `closed` para as demais ou `all` para ambas. Padrão `open`. |
| `deadlineFrom`, `deadlineTo` | Limites inclusivos no formato `AAAA-MM-DD`, na data de Brasília. Ao informar um limite, a busca inclui somente itens com prazo dentro do intervalo. |
| `page` | Página a partir de 1. Padrão 1. |
| `limit` | Tamanho da página, de 1 a 100. Padrão 25. |

Use UTF-8 e codifique os parâmetros da URL. O exemplo abaixo busca oportunidades abertas em todas as fontes selecionadas.

```powershell
$radarQuery = [Uri]::EscapeDataString('("energia solar" OU hidrogênio) -bolsa')
$radarResult = Invoke-RestMethod -Uri "$radarBase/api/v1/opportunities?q=$radarQuery&limit=25" -Headers $radarHeaders
$radarResult.items | ConvertTo-Json -Depth 10
```

Exemplo de resposta com dados ilustrativos.

```json
{
  "asOf": "2026-12-02T15:00:00.000Z",
  "page": 1,
  "limit": 25,
  "total": 1,
  "nextPage": null,
  "sources": [
    {
      "id": "finep",
      "name": "Finep",
      "url": "https://example.org/fontes/finep",
      "syncedAt": "2026-12-02T14:00:00.000Z",
      "portals": []
    }
  ],
  "items": [
    {
      "id": "chamada-123",
      "sourceId": "finep",
      "sourceName": "Finep",
      "portalId": null,
      "portalName": null,
      "title": "Chamada para projetos de energia solar",
      "code": "123/2026",
      "objective": "Financiar projetos de pesquisa e inovação.",
      "statusLabel": "Aberta",
      "open": true,
      "deadline": "2026-12-18T18:00:00-03:00",
      "deadlineDay": "2026-12-18",
      "url": "https://example.org/chamadas/123",
      "details": { "Público": "Instituições de pesquisa" },
      "links": [{ "label": "Edital", "url": "https://example.org/chamadas/123.pdf" }]
    }
  ]
}
```

- `asOf` é o instante, em UTC, usado para calcular a disponibilidade. `sources` contém a cobertura da consulta, inclusive fontes selecionadas sem resultados.
- `statusLabel` é o rótulo publicado pela fonte. `open` combina a informação da fonte com o prazo vigente. `deadline` preserva a data ou o horário original quando disponível, e `deadlineDay` indica o dia em Brasília. Os dois podem ser `null`.
- `objective`, `details` e `links` são os dados presentes no catálogo. O campo `url` aponta para a página individual publicada pela fonte. Alguns portais só divulgam a descrição completa nessa página.
- Combine `sourceId` e `id` para identificar o resultado entre consultas. Para percorrer a lista, mantenha os filtros e solicite `nextPage` até chegar a `null`. Atualizações do catálogo e vencimentos entre requisições podem alterar as páginas. A ordem segue a relevância e, nos empates, a disponibilidade e o prazo.

## Respostas de erro

As rotas `/api/v1/` retornam `error` em português com um `code` estável para os erros abaixo.

| HTTP | Código | Significado |
| --- | --- | --- |
| `400` | `invalid_query`, `invalid_parameters`, `invalid_source` | Corrija a expressão, os parâmetros ou o ID da fonte. |
| `401` | `invalid_token` | Token ausente, inválido, expirado ou revogado. |
| `403` | `source_not_allowed` | A fonte existe, mas está fora das Preferências da conta. |
| `404` | `not_found` | Rota da API desconhecida. |
| `405` | `method_not_allowed` | As rotas de consulta aceitam apenas GET. |
| `500` | — | Falha interna ou catálogo temporariamente indisponível. |

Uma consulta válida sem resultados devolve `200`, `total: 0` e `items: []`.
