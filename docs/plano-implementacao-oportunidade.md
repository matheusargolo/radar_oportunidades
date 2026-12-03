# Plano de implementação da entidade Oportunidade

Introduzir o catálogo consolidado em paralelo ao atual, validar os vínculos e a disponibilidade com os mesmos dados e trocar os consumidores em etapas. A API pública v1 e o histórico dos alertas definem os requisitos de compatibilidade. [Arquitetura](arquitetura-oportunidade.md) · [Contrato de dados](contrato-oportunidade.md)

## Sequência de trabalho

### 1. Registrar e traduzir

- Registrar capturas separadamente da revisão pública. Implementar validação para campos comuns, evidências, URLs, datas e escopos. Identificar cada tradução pela revisão da captura e pela versão do tradutor, de modo que uma repetição possa continuar ou reutilizar o trabalho.
- Introduzir um adaptador para os atuais `items` e `records`. Ler cópias v1 e v2 sem rede. Usar evidência legada quando sua semântica for conhecida e deixar ausente o que a cópia não conservou.
- Migrar primeiro SIGITEC e Conexões para cobrir portais agrupados, FAPERJ para cronogramas, FAPESP para fluxo contínuo, CAPES para abertura sem prazo conhecido e FomentaBR e Atlas para republicações. Usar uma amostra offline do HubMG Gov, com a evidência oficial que explica os diferentes prazos. As demais fontes entram pelo adaptador e ganham tradutores próprios conforme seus campos forem revisados.

### 2. Persistir as identidades e publicar em paralelo

- Criar o vínculo único entre chave de origem e ID do Radar. Registrar correspondências oficiais, IDs anteriores, decisões de junção e a evidência que as sustenta. Incluir o ID anterior das oportunidades suprimidas pela regra atual de agrupamento da Petrobras quando a correspondência for comprovada.
- No modo local, usar o bloqueio e a gravação atômica de `opportunities.json` para publicar a revisão e o mapa de identidade. Guardar capturas ainda em processamento no diretório de dados. No Turso, usar as capturas compactadas por coletor e tabelas próprias para os vínculos e dados traduzidos. Publicar o catálogo por transação, conferindo a revisão de base também em reprocessamentos concorrentes.
- Preservar `version` e `sources` do backup v2. Acrescentar a seção opcional `opportunityIdentity`, com versão própria, vínculos entre origem e ID global e IDs anteriores exportáveis. Construir a exportação com campos explícitos e filtrá-la pelas fontes autorizadas, inclusive os IDs anteriores. Restaurar os vínculos existentes antes de reprocessar as fontes. Para importações em catálogo já preenchido, validar colisões antes de escrever e preservar as identidades instaladas quando correspondam ao mesmo edital.
- Gerar a projeção paralela das mesmas capturas usadas pelo catálogo atual. Comparar, por fonte, quantidades, vínculos propostos, itens abertos, prazos por etapa, conflitos, registros rejeitados e dados legados sem evidência suficiente. Usar apenas o catálogo de comparação nessa fase.

### 3. Mudar os consumidores

- Fazer a busca, o Painel e as abas consultarem a projeção autorizada do catálogo. Usar o ID do Radar no Painel e manter a identidade local do portal onde necessária para detalhes. Aplicar o filtro de fonte antes de indexar, ordenar e paginar. Manter `SourceHeading`, `OpportunityDialog` e a apresentação específica de cada fonte.
- Resolver detalhes por origem permitida. Ao explorar uma fonte, limitar a projeção a ela. Revisar o cache local das abas para distinguir formatos de catálogo e respeitar a renovação após mudança de perfil ou sincronização.
- Entregar uma projeção de compatibilidade para a API v1. Ela mantém IDs compostos e linhas por fonte conforme o contrato atual, inclusive o agrupamento Petrobras já oferecido. Preservar os campos, regras de disponibilidade, filtros, paginação e ordenação anteriores quando divergirem das novas regras do catálogo. A rota interna usada pelo React apresenta o ID global e o novo cronograma.
- Conferir que as atualizações pela aba, pelo lote do perfil e pelo CLI chegam ao mesmo catálogo publicado. Preservar a indicação de fontes sem cópia e a recuperação de cada fonte em caso de falha parcial.

### 4. Migrar os alertas e concluir a virada

- Antes de trocar a leitura dos alertas, introduzir uma versão de compatibilidade que reconheça chaves históricas e IDs globais. Resolver os registros de `radar_alert_seen` por vínculo de origem. Preservar entradas temporariamente sem correspondência para resolvê-las quando a fonte reaparecer.
- Na avaliação, compor cada resultado a partir das origens atualizadas e permitidas para aquela busca. Quando uma busca já cobre algumas fontes, os itens que aparecem somente em uma fonte recém-coberta entram na sua base de referência. Um item que também aparece em uma fonte já coberta continua elegível. Cada alerta usa uma ocorrência por ID global, inclusive quando dois IDs anteriores passam a identificar a mesma chamada.
- Tratar mensagens já enfileiradas com a chave, o conteúdo e o estado com que foram criadas. Adaptar a leitura do histórico e a deduplicação em transação, preservando as regras de reserva para envio, nova tentativa e entrega incerta. Revisões do mesmo edital passam a ser reconhecidas como a mesma oportunidade na política atual de alertas.
- Ativar as novas leituras e a deduplicação após validar a comparação e os cenários de falha em ambiente isolado. Manter um caminho de retorno para a versão compatível da etapa anterior. Nesse retorno, reverter a leitura para a projeção anterior e preservar as capturas, o mapa de IDs e o histórico dos envios já aceitos.

## Arquivos previstos na implementação

| Caminho | Trabalho previsto |
| --- | --- |
| `server/opportunity-translation.js` | Novo módulo para o contrato de tradução, o adaptador legado e a validação dos fatos. |
| `server/opportunity-identity.js` | Novo módulo para vínculos de origem, reconciliação de identidades e resolução de IDs anteriores. |
| `server/opportunity-catalog.js` | Novo módulo para compor projeções autorizadas, conciliar evidências e oferecer entradas comuns aos consumidores. |
| [server/sources/](../server/sources/) | Conservar extração e detalhes de cada portal, ajustando os coletores piloto para registrar e traduzir os dados disponíveis. |
| [server/store.js](../server/store.js), [server/cloud-catalog.js](../server/cloud-catalog.js), [server/cloud-import.js](../server/cloud-import.js) | Ligar captura, persistência, publicação e restauração nos ambientes local e Turso. |
| [server/opportunities.js](../server/opportunities.js), [server/opportunity-search.js](../server/opportunity-search.js), [server/opportunity-api.js](../server/opportunity-api.js), [server/index.js](../server/index.js) | Centralizar disponibilidade e busca, preservar a API v1 e entregar a projeção interna ao React. |
| [src/panel.jsx](../src/panel.jsx), [src/main.jsx](../src/main.jsx), [src/source-catalogs.js](../src/source-catalogs.js), [src/sources/](../src/sources/) | Exibir cronogramas, abertura e origens permitidas. Encaminhar os detalhes pelo modal e adaptar o cache das abas. |
| [server/alerts.js](../server/alerts.js), [server/alert-repository.js](../server/alert-repository.js), [server/alert-message.js](../server/alert-message.js) | Buscar na revisão publicada, reconhecer itens já vistos e manter o fluxo atual de entrega e formatação. |

## Critérios de aceite

| Cenário | Resultado esperado |
| --- | --- |
| Republicação e retificação | Um edital com várias origens ocupa uma linha no Painel. Uma retificação corrige apenas os fatos afetados, preservando ID e evidências anteriores. Editais de emissores ou edições diferentes mantêm IDs distintos. |
| Prazo, fuso e etapas | Cobrir início futuro, fim inclusivo no dia local, instante com fuso, precisão desconhecida, fluxo contínuo e inscrição em várias etapas. Depois da etapa inicial do HubMG Gov, as demais datas aparecem como marcos condicionais. |
| Atualização e reprocessamento | Reexecutar a mesma captura conserva IDs. Uma chamada removida de uma fonte ainda aparece por outra origem ativa. Uma captura atrasada ou inválida preserva a revisão mais recente válida. Revise o comportamento com sincronizações concorrentes e com uma fonte que confirma catálogo vazio. |
| Perfil, exploração e API v1 | Um perfil parcial vê apenas fatos e origens permitidos, inclusive na busca por texto e no backup. Abas e detalhes antigos continuam funcionando. Compare respostas, paginação e filtros da API v1 com amostras anteriores. |
| Backup e importação | Restaurar v1 e v2 sem consultas externas. Exportar e importar as novas identidades, inclusive IDs anteriores autorizados. Verificar a persistência do catálogo no JSON local e num Turso descartável. |
| Histórico e envio de alertas | Um edital já visto sob uma chave anterior deixa de ser novidade mesmo após republicação, retificação ou junção. Cobrir fonte recuperada, fila pendente, tentativa SMTP temporária, entrega incerta e retorno à versão compatível. |

Na implementação, rodar `npm test` e `npm run build` com Node.js 22.13 ou superior. Usar `DATA_DIR` isolado e `RADAR_TEST_LIBSQL_URL` para o teste remoto descartável. Depois das mudanças no Painel, verificar filtro por fonte, abertura de detalhes e rolagem da tabela em tela estreita. A publicação no Render segue a verificação de commit, HTTPS e sessão descrita nas instruções do repositório. [Verificação e publicação](../AGENTS.md)
