# Manutenção com Codex

Use o [README](README.md) para instalar e rodar. Use Node.js 22.13 ou mais recente. No PowerShell, prefira `npm.cmd` quando a execução de scripts estiver bloqueada.

## Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `src/main.jsx`, `src/sources/` | Navegação por fonte, visualizações, busca e filtros |
| `src/panel.jsx`, `src/panel.css`, `server/opportunity-search.js` | Página inicial `#painel`, cards e motor de busca compartilhado com a API |
| `server/opportunity-api.js`, `docs/api.md` | API de leitura versionada para integrações |
| `server/sources/index.js` | Registro de coletores |
| `server/sources/petrobras.js` | Coleta e normalização exclusivas do SIGITEC |
| `server/opportunities.js` | Interpretação de prazo e disponibilidade, compartilhada com React |
| `server/store.js` | Orquestração das fontes, compatibilidade do JSON, validação e gravação atômica |
| `server/index.js`, `server/sync.js` | API, exportação, arquivos do build e sincronização via CLI |
| `test/opportunities.test.js` | Testes offline de prazos, backup e falhas parciais |
| `test/panel.test.js` | Testes offline de operadores, filtros e disponibilidade no Painel |

## Contas

- `server/auth.js` usa SQLite no diretório de dados para contas, sessões, permissões e preferências. As rotas ficam em `server/auth-routes.js` e a interface em `src/account.jsx`.
- Preserve a separação entre o backup de oportunidades e a base de contas. Mantenha senhas, sessões, convites e links de recuperação ou confirmação fora dos logs e do Git.
- A API de leitura usa um token de 90 dias por conta. A emissão e a revogação exigem a sessão da conta. O token de leitura usa as fontes atuais do perfil e seu hash fica na base de contas.
- A exploração autentica o usuário e consulta uma fonte por vez, sem gravar preferências. Painel, lote, backup e abas usam as fontes do perfil. As rotas de gestão exigem administrador, inclusive para aprovar cadastros pendentes. A suspensão invalida as sessões e os links de recuperação ou troca de e-mail ativos.

## Publicação

- O serviço `radaroportunidades` roda no Render Free e publica automaticamente os commits enviados para `origin/main`. `render.yaml` registra a configuração para recriar o serviço. O ambiente Render exige as variáveis do Turso na inicialização.
- Quando a tarefa for alterar a aplicação no Render, rode os testes e o build, envie o commit para `origin/main` e acompanhe a publicação. Verifique o deploy do commit no Render ou confirme que o site HTTPS serve os arquivos do novo build. Confira também `GET /api/session` e faça login para testar a mudança quando houver acesso a uma conta. Informe o commit e as verificações feitas.
- `server/database.js` usa SQLite em disco no desenvolvimento e libSQL remoto no Render. As operações de conta em várias etapas usam transações. `server/cloud-catalog.js` grava os dados compactados por fonte e preserva o backup JSON como formato de exportação. Preserve o caminho de armazenamento local e a leitura dos backups antigos.
- Use `server/cloud-import.js` para transferir o catálogo e as contas para uma instância vazia do Turso. Mantenha credenciais e cópias de contas fora do Git. Para testar o transporte remoto com um banco descartável, defina `RADAR_TEST_LIBSQL_URL` ao rodar `npm test`.

## Acompanhamento da rotina noturna

- Ao verificar a saúde do Radar, abra [Operação da coleta e dos alertas](docs/operacao-alertas.md). Consulte os relatórios em `logs/radar/`, os artefatos das últimas execuções do GitHub Actions e os eventos persistidos no Turso. Confira se houve coleta recente e se a ausência de e-mail se deve à falta de novidades, ao SMTP ou à falha da rotina.

## Fontes cadastradas

Consulte o [mapa de portais e pontos de coleta](docs/fontes.md). O registro de coletores fica em `server/sources/index.js` e as visualizações em `src/sources/index.jsx`. SIGITEC e Conexões têm coletores e cópias próprios. O store expõe os dois como **Petrobras** e reconhece o ID anterior `conexoes` nas preferências. Use `SourceHeading` e os estilos compartilhados em `src/sources/`, preservando os campos e a apresentação de cada fonte. As listagens exibem apenas metadados curtos. Use o callback `onDetails(item, presentation)` da aba para abrir `OpportunityDialog` com a descrição, os campos da fonte e o link oficial.

## Contrato de um coletor

Cada módulo em `server/sources/` exporta um objeto com `id` estável, `name` para exibição, `url` pública e uma função assíncrona `collect({ fetch })`. Registre o objeto na lista em `server/sources/index.js`. Use um identificador distinto para cada fonte. O `fetch` injetado permite testes sem rede.

A coleta devolve `{ items, records }`. Cada item tem `id`, `code`, `title`, `objective`, `statusLabel`, `deadline` e `url` como strings, além de `submissionsOpen` como booleano. Use strings vazias para campos opcionais. Preserve IDs estáveis e únicos dentro da fonte. Use o link público individual da oportunidade. O servidor acrescenta `sourceId` ao catálogo entregue à interface. Em `records`, salve os registros de origem em formato JSON. Use `details` para os campos adicionais e `links` para documentos públicos no formato `{ label, url }`. Quando uma página individual trouxer mais dados, o coletor pode exportar `loadDetails({ item, fetch })` e retornar `{ objective, fields, links }`. A consulta ocorre ao abrir o modal e usa o URL do registro salvo. Valide a origem e o caminho no coletor e defina um tempo limite.

Cada coletor implementa a extração, a paginação, a leitura de prazos e a tradução do status para a estrutura da sua fonte. APIs documentadas, HTML e documentos podem exigir abordagens diferentes. O catálogo compartilha o contrato, a validação e a persistência. Quando a fonte oferece um timestamp com fuso, preserve-o. Para dia sem hora, use `AAAA-MM-DD`. Em caso de erro de rede, falha de parse ou parte da listagem indisponível, lance um erro para preservar a cópia anterior. Retorne uma lista vazia quando a própria fonte confirmar que o catálogo está vazio. Use limites de tempo nas requisições e registros sintéticos nos testes. O SIGITEC devolve uma lista completa em JSON. Seu `nodeBackend` define o caminho público dos detalhes e o status `A` indica abertura.

## Persistência e verificação

- Preserve `data/opportunities.json`. A versão 2 guarda uma entrada por fonte com `syncedAt`, `items` normalizados e `records` de origem. A versão 1 deve continuar legível como uma cópia do SIGITEC Petrobras sem consulta externa.
- A primeira abertura de uma aba de fonte consulta o portal se a cópia local estiver ausente. O Painel lê as cópias das fontes do perfil pelo `GET /api/opportunities` autenticado e indica fontes sem cópia. Use **Atualizar minhas fontes** para coletar em lote. Em uma falha parcial, grave os resultados completos das fontes que responderam e mantenha as demais cópias.
- O arquivo `opportunities.lock` serializa a leitura e a gravação entre servidor e CLI. Após um encerramento forçado, se o bloqueio persistir, confirme que não há gravação em andamento antes de remover esse arquivo do diretório de dados.
- Nas abas, a busca e os filtros atuam sobre a fonte selecionada. No Painel, a busca cruza as fontes do perfil e usa `acceptsProposal` para exibir oportunidades abertas por padrão. Pagine depois de filtrar e ordenar. Use `OpportunityDialog` para os detalhes dos cards, com a identidade composta por fonte e ID da oportunidade.
- Mantenha dados, arquivos temporários, dependências e builds fora do Git. Use `DATA_DIR` isolado nos testes de integração.
- Rode `npm test` e `npm run build`. Após mudanças no painel, confirme a filtragem por fonte e a rolagem da tabela em telas estreitas. Após mudanças no Compose, verifique o build e confirme que os dados do volume anterior continuam acessíveis.
