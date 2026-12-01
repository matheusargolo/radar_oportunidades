# Manutenção com Codex

Use o [README](README.md) para instalar e rodar. Use Node.js 22.12 ou mais recente. No PowerShell, prefira `npm.cmd` quando a execução de scripts estiver bloqueada.

## Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `src/main.jsx`, `src/styles.css` | Painel em português, busca, filtros, ordenação e paginação |
| `server/sources/index.js` | Registro de coletores |
| `server/sources/petrobras.js` | Coleta e normalização exclusivas do SIGITEC |
| `server/opportunities.js` | Interpretação de prazo e disponibilidade, compartilhada com React |
| `server/store.js` | Orquestração das fontes, compatibilidade do JSON, validação e gravação atômica |
| `server/index.js`, `server/sync.js` | API, exportação, arquivos do build e sincronização via CLI |
| `test/opportunities.test.js` | Testes offline de prazos, backup e falhas parciais |

## Contrato de um coletor

A próxima fonte planejada é a de editais da FAPERJ. Use um módulo próprio em `server/sources/faperj.js` e confirme a listagem pública, a paginação e os estados dos editais antes de registrá-lo.

Cada módulo em `server/sources/` exporta um objeto com `id` estável, `name` para exibição, `url` pública e uma função assíncrona `collect({ fetch })`. Registre o objeto na lista em `server/sources/index.js`. Use um identificador distinto para cada fonte. O `fetch` injetado permite testes sem rede.

A coleta devolve `{ items, records }`. Cada item tem `id`, `code`, `title`, `objective`, `statusLabel`, `deadline` e `url` como strings, além de `submissionsOpen` como booleano. Use strings vazias para campos opcionais. Preserve IDs estáveis e únicos dentro da fonte. Use o link público individual da oportunidade. O servidor acrescenta `sourceId` ao catálogo entregue à interface. Em `records`, salve os registros de origem em formato JSON.

O coletor resolve paginação, extração e tradução do status oficial. Quando a fonte oferece um timestamp com fuso, preserve-o. Para dia sem hora, use `AAAA-MM-DD`. Em caso de erro de rede, falha de parse ou parte da listagem indisponível, lance um erro para preservar a cópia anterior. Retorne uma lista vazia quando a própria fonte confirmar que o catálogo está vazio. Use limites de tempo nas requisições e registros sintéticos nos testes. O SIGITEC devolve uma lista completa em JSON. Seu `nodeBackend` define o caminho público dos detalhes e o status `A` indica abertura.

## Persistência e verificação

- Preserve `data/opportunities.json`. A versão 2 guarda uma entrada por fonte com `syncedAt`, `items` normalizados e `records` de origem. A versão 1 deve continuar legível como uma cópia do SIGITEC Petrobras sem consulta externa.
- A primeira abertura consulta as fontes se a cópia local estiver ausente. Atualizações posteriores são explícitas. Em uma falha parcial, grave os resultados completos das fontes que responderam e mantenha as demais cópias.
- O arquivo `opportunities.lock` serializa a leitura e a gravação entre servidor e CLI. Após um encerramento forçado, se o bloqueio persistir, confirme que não há gravação em andamento antes de remover esse arquivo do diretório de dados.
- A busca e os filtros atuam sobre todo o catálogo. Pagine depois de filtrar e ordenar.
- Mantenha dados, arquivos temporários, dependências e builds fora do Git. Use `DATA_DIR` isolado nos testes de integração.
- Rode `npm test` e `npm run build`. Após mudanças no painel, confirme a filtragem por fonte e a rolagem da tabela em telas estreitas. Após mudanças no Compose, verifique o build e confirme que os dados do volume anterior continuam acessíveis.
