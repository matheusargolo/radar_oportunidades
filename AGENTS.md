# Manutenção com Codex

Use o [README](README.md) para instalar e rodar. Use Node.js 22.13 ou mais recente. No PowerShell, prefira `npm.cmd` quando a execução de scripts estiver bloqueada.

## Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `src/main.jsx`, `src/sources/` | Navegação por fonte, visualizações, busca e filtros |
| `src/panel.jsx`, `src/panel.css`, `server/opportunity-search.js` | Página inicial `#painel`, cards e motor de busca compartilhado com a API |
| `server/opportunity-api.js`, `docs/api.md` | API de leitura versionada para integrações |
| `server/openapi.js`, `server/api-docs.js` | Contrato OpenAPI e Swagger UI local |
| `src/tutorial.jsx` | Guia público do Radar e exemplo de consulta pelo Swagger |
| `src/analysis.jsx`, `src/decision-matrix.jsx`, `server/analysis.js` | Busca, decisões individuais, esforço e gráfico de oportunidades |
| `src/sources/opportunity-actions.jsx` | Ações de triagem compartilhadas entre listagens e detalhes |
| `server/sources/index.js` | Registro de coletores |
| `server/sources/petrobras.js` | Coleta e normalização exclusivas do SIGITEC |
| `server/opportunities.js` | Interpretação de prazo e disponibilidade, compartilhada com React |
| `server/store.js` | Orquestração das fontes, compatibilidade do JSON, validação e gravação atômica |
| `server/index.js`, `server/sync.js` | API, exportação, arquivos do build e sincronização via CLI |
| `test/opportunities.test.js` | Testes offline de prazos, backup e falhas parciais |
| `test/panel.test.js` | Testes offline de operadores, filtros e disponibilidade no Painel |

Ao mudar uma rota, atualize `server/openapi.js` e verifique a especificação em `/api/openapi.json` e a execução de consultas no Swagger em `/api/docs`. Mantenha o tutorial e `docs/api.md` alinhados com o fluxo de sessão e token. O teste de navegador abre as páginas públicas e executa uma consulta de saúde no Swagger.

## Contas

- `server/auth.js` usa SQLite no diretório de dados para contas, sessões, permissões e preferências. As rotas ficam em `server/auth-routes.js` e a interface em `src/account.jsx`.
- Preserve a separação entre o backup de oportunidades e a base de contas. Mantenha senhas, sessões, convites e links de recuperação ou confirmação fora dos logs e do Git.
- A API de leitura usa um token de 90 dias por conta. A emissão e a revogação exigem a sessão da conta. O token de leitura usa as fontes atuais do perfil e seu hash fica na base de contas.
- As abas, o Painel, o lote e o backup usam as fontes do perfil. O seletor Outras fontes permite consultar as demais com sessão autenticada. O parâmetro explore permite consultar uma fonte fora do perfil sem gravar preferências. As rotas de gestão exigem administrador, inclusive para aprovar cadastros pendentes. A suspensão invalida as sessões e os links de recuperação ou troca de e-mail ativos.

## Produção e rotina noturna

- Use Docker Compose e o SQLite local no volume persistente. O servidor HTTP, a rotina em `server/nightly.js` e as CLIs compartilham o mesmo banco. Preserve a leitura de catálogos JSON legados e a restauração dos dados de conta.
- Rode os testes, o build e a verificação por navegador antes de atualizar. Confira o estado do contêiner, `/api/session` e `/health/nightly`. Use o [guia de operação](docs/operacao-alertas.md) para cron, SMTP, backup e restauração.
- A rotina roda pelo cron do host. Para verificar entregas e coletas, consulte os eventos do SQLite via administração, o log do job e o SMTP. Proteja credenciais, senhas e arquivos de backup.

## Fontes cadastradas

Consulte o [mapa de portais e pontos de coleta](docs/fontes.md). O registro de coletores fica em `server/sources/index.js` e as visualizações em `src/sources/index.jsx`. SIGITEC e Conexões têm coletores e cópias próprios. O store expõe os dois como **Petrobras** e reconhece o ID anterior `conexoes` nas preferências. Use `SourceHeading` e os estilos compartilhados em `src/sources/`, preservando os campos e a apresentação de cada fonte. As listagens exibem apenas metadados curtos. Use o callback `onDetails(item, presentation)` da aba para abrir `OpportunityDialog` com a descrição, os campos da fonte e o link oficial.

Os índices ministeriais estão em `server/sources/ministerios.js`. O recorte exige chamamento, seleção ou contrato para executar um projeto, estudo ou entrega técnica. Quando a publicação indicar prazo ou valor somente no PDF, preserve o link do edital e deixe o metadado em aberto até ter evidência para preenchê-lo.

## Contrato de um coletor

Cada módulo em `server/sources/` exporta um objeto com `id` estável, `name` para exibição, `url` pública e uma função assíncrona `collect({ fetch })`. Registre o objeto na lista em `server/sources/index.js`. Use um identificador distinto para cada fonte. O `fetch` injetado permite testes sem rede.

A coleta devolve `{ items, records }`. Cada item tem `id`, `code`, `title`, `objective`, `statusLabel`, `deadline` e `url` como strings, além de `submissionsOpen` como booleano. Use strings vazias para campos opcionais. Preserve IDs estáveis e únicos dentro da fonte. Use o link público individual da oportunidade. O servidor acrescenta `sourceId` ao catálogo entregue à interface. Em `records`, salve os registros de origem em formato JSON. Use `details` para os campos adicionais e `links` para documentos públicos no formato `{ label, url }`. Quando uma página individual trouxer mais dados, o coletor pode exportar `loadDetails({ item, fetch })` e retornar `{ objective, fields, links }`. A consulta ocorre ao abrir o modal e usa o URL do registro salvo. Valide a origem e o caminho no coletor e defina um tempo limite.

Cada coletor implementa a extração, a paginação, a leitura de prazos e a tradução do status para a estrutura da sua fonte. APIs documentadas, HTML e documentos podem exigir abordagens diferentes. O catálogo compartilha o contrato, a validação e a persistência. Quando a fonte oferece um timestamp com fuso, preserve-o. Para dia sem hora, use `AAAA-MM-DD`. Em caso de erro de rede, falha de parse ou parte da listagem indisponível, lance um erro para preservar a cópia anterior. Retorne uma lista vazia quando a própria fonte confirmar que o catálogo está vazio. Use limites de tempo nas requisições e registros sintéticos nos testes. O SIGITEC devolve uma lista completa em JSON. Seu `nodeBackend` define o caminho público dos detalhes e o status `A` indica abertura.

## Persistência e verificação

- Preserve `data/opportunities.json`. A versão 2 guarda uma entrada por fonte com `syncedAt`, `items` normalizados e `records` de origem. A versão 1 deve continuar legível como uma cópia do SIGITEC Petrobras sem consulta externa.
- A abertura de uma aba lê apenas a cópia local, mesmo quando ela estiver ausente. A consulta ao portal acontece na atualização explícita ou na rotina noturna. O Painel lê as cópias das fontes do perfil pelo `GET /api/opportunities` autenticado e indica fontes sem cópia. Use **Atualizar minhas fontes** para coletar em lote. Em uma falha parcial, grave os resultados completos das fontes que responderam e mantenha as demais cópias.
- No modo JSON de desenvolvimento, o arquivo `opportunities.lock` serializa as gravações entre servidor e CLI. O modo SQLite usa transações. Após um encerramento forçado, se o bloqueio persistir, confirme que não há gravação em andamento antes de remover esse arquivo do diretório de dados.
- Nas abas, a busca e os filtros atuam sobre a fonte selecionada. No Painel, a busca cruza as fontes do perfil e usa `acceptsProposal` para exibir oportunidades abertas por padrão. Pagine depois de filtrar e ordenar. Use `OpportunityDialog` para os detalhes dos cards, com a identidade composta por fonte e ID da oportunidade.
- As decisões de triagem são exclusivas e individuais por conta. Repetir a decisão ativa remove a classificação. Ordene priorizadas, acompanhadas, sem decisão e descartadas antes de paginar. O gráfico usa decisão e esforço salvos, ordena os pontos por prazo dentro de cada espaço e abre o mesmo modal de detalhes.
- Mantenha dados, arquivos temporários, dependências e builds fora do Git. Use `DATA_DIR` isolado nos testes de integração.
- Rode `npm test` e `npm run build`. Após mudanças no painel, confirme a filtragem por fonte e a rolagem da tabela em telas estreitas. Após mudanças no Compose, verifique o build e confirme que os dados do volume anterior continuam acessíveis.
