# Plano de melhorias do Radar de Oportunidades

A primeira entrega deve garantir que o pesquisador veja o prazo vigente em qualquer tela e que um alerta preparado sobreviva a falhas e reinícios. A segunda deve melhorar a confiança nas fontes, nas identidades e na busca. Com essa base, **Análises** pode evoluir de uma triagem de resultados para uma carteira de chamadas acompanhadas, com próximos passos e alertas relevantes.

Este documento registra o diagnóstico e o plano de 3 de dezembro de 2026. Para operar a instalação atual, consulte o [guia do servidor próprio](operacao-alertas.md).

## Diagnóstico em 3 de dezembro de 2026

- **Operação.** Às 16h41 de Brasília, `/api/session` e `/health/nightly` respondiam com HTTP 200. As 34 integrações ativas tinham cópia, reunidas em 33 fontes exibidas. Naquele horário, 31 cópias tinham mais de 24 horas e todas tinham menos de 48 horas. O estado da rotina de 3 de dezembro era `waiting`, antes da janela das 21h. [Sessão](https://radaroportunidades.onrender.com/api/session) · [Saúde da rotina](https://radaroportunidades.onrender.com/health/nightly) · [Guia de operação](operacao-alertas.md)
- **Coleta e envio.** O histórico no GitHub tinha uma execução manual às 22h37 de 2 de dezembro, após a janela. O workflow entrou no repositório às 22h32. O Turso registrava testes manuais e dois aceites de e-mail pelo SMTP, sem execução noturna registrada naquele momento. O teste da FAPESP encontrou nove resultados. O aceite pelo SMTP confirma a aceitação da mensagem pelo provedor. A execução agendada completa ainda precisava ser observada. [Execução manual](https://github.com/matheusargolo/radar_oportunidades/actions/runs/47013031977) · [Workflow](https://github.com/matheusargolo/radar_oportunidades/blob/8144a52/.github/workflows/coleta-noturna.yml)
- **Verificação local.** Os 25 testes e o build passaram no commit `eb4b5f8`. A auditoria do npm das dependências de produção retornou zero avisos no momento da consulta. A revisão também confirmou, em cenários isolados, perda de uma mensagem pendente entre noites, prazo desatualizado no navegador e casos de identidade e calendário descritos abaixo. [Suíte](../test/) · [Ferramentas do projeto](../package.json)

## Entrega 1 · Confiabilidade da rotina e dos prazos

### 1. Comprovar e recuperar a coleta noturna

Registrar início e fim de cada etapa, duração e resultado por portal, cópias reaproveitadas, buscas realmente avaliadas e estados de envio. Exibir a **última rodada concluída** junto com o estado do dia corrente. Acompanhar a primeira execução automática e prever retomada controlada de uma rodada perdida, usando o mesmo identificador da rodada para evitar trabalho duplicado. O monitor de fora da aplicação deve detectar também quando a rodada sequer começa. Hoje o workflow acorda o serviço, a aplicação roda dentro da janela das 21h e a coleta percorre as fontes até o limite interno de 45 minutos. O agendamento do GitHub pode sofrer atraso. [Rotina](../server/alerts.js#L109) · [Monitor](https://github.com/matheusargolo/radar_oportunidades/blob/8144a52/.github/workflows/coleta-noturna.yml) · [Eventos agendados do GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

**Aceite.** Uma rodada automática e uma retomada simulada ficam rastreáveis do início ao fim. Uma falha externa aparece com o portal e o motivo, e uma rodada ausente gera aviso ao responsável. Propor sete noites de observação para definir metas de cobertura por portal e tempo de conclusão com dados do próprio Radar.

### 2. Fazer o alerta sobreviver à virada do dia

Manter uma fila durável, com histórico por lote e estados distintos para pendência, nova tentativa, recusa, entrega incerta, aceite SMTP e cancelamento. Enviar em nova tentativa após reinício ou virada com as permissões e os prazos revalidados. Avaliar a cobertura por portal e permitir incluir um portal recuperado sem repetir os itens já notificados. Hoje uma nova avaliação pode apagar a mensagem anterior e a entrega só procura pendências do dia corrente. Uma falha no Conexões também pode bloquear as buscas do SIGITEC, mesmo quando este tem cópia nova. [Fila](../server/alert-repository.js#L77) · [Cobertura e entrega](../server/alerts.js#L24)

**Aceite.** Uma mensagem preparada antes de uma falha do SMTP continua rastreável no dia seguinte. Cada oportunidade elegível chega uma vez, as vencidas ou fora do escopo recebem um desfecho explícito e os envios incertos ficam visíveis para conferência. Uma indisponibilidade no SIGITEC ou no Conexões preserva a avaliação do outro portal.

### 3. Revalidar a cópia do navegador e mostrar sua idade

Abrir a aba com a cópia local para manter a velocidade e revalidar a revisão em segundo plano. Exibir a última atualização bem-sucedida e sinalizar quando a cópia exibida está antiga ou quando a consulta falhou. Preservar a navegação entre abas e impedir que uma resposta atrasada sobrescreva dados mais novos. Em teste isolado no Chromium, uma retificação publicada pelo servidor continuou invisível na aba mesmo após recarregar a página. [Cache das abas](../src/source-catalogs.js#L21)

**Aceite.** A mesma retificação aparece no Painel, em Análises, na aba da fonte e na exploração após revalidação. Uma falha de rede preserva a última cópia útil com data e estado visíveis.

## Entrega 2 · Integridade do catálogo e proteção dos dados

### 4. Corrigir identidades com evidência e possibilidade de revisão

Usar identificadores oficiais estáveis por portal, tratar âncoras relevantes e exigir compatibilidade de emissor, edição e modalidade antes de vincular publicações. Registrar o motivo de cada vínculo e permitir corrigir um agrupamento com histórico. Em cenários sintéticos, duas chamadas na mesma página, com âncoras distintas, foram unidas. Em outro caso, uma mudança de rota do SIGITEC gerou dois IDs para o mesmo registro oficial. [Resolução de identidade](../server/opportunity-identity.js#L9) · [Extrator SIGITEC](../server/sources/petrobras.js#L11)

**Aceite.** Chamadas distintas preservam IDs próprios. Mudança de rota ou republicação preserva a oportunidade e suas decisões. Corrigir um agrupamento mantém um tratamento explícito para links anteriores, decisões de Análises e histórico de envios.

### 5. Unificar datas, etapas e busca por situação

Validar os horários informados, conservar a precisão original e comparar instantes exatos quando ambos têm hora e fuso. Preservar a vigência de cancelamentos e suspensões ao conciliar o calendário. Completar dados entre origens da mesma etapa quando forem compatíveis e sinalizar divergência apenas quando os valores forem incompatíveis. Usar a situação vigente em filtros e resultados, com o rótulo original disponível para conferência. A revisão reproduziu um edital cancelado tratado como aberto por causa de um cronograma futuro, um horário impossível aceito, um falso conflito quando uma fonte omitia a abertura e uma chamada encerrada recuperada pelo filtro de situação aberta. [Tradução](../server/opportunity-translation.js#L5) · [Conciliação](../server/opportunity-catalog.js#L30) · [Busca](../server/opportunity-search.js#L107)

**Aceite.** Painel, Análises e abas concordam sobre o ingresso. A ordenação respeita dois horários diferentes no mesmo dia. Casos com data sem hora, fuso internacional, fluxo contínuo, etapas condicionadas, cancelamento e retificação têm testes. A API v1 mantém o contrato já publicado.

### 6. Validar a completude e informar o recorte de cada fonte

Medir páginas previstas e lidas, total informado, itens recusados e motivo do descarte. Se uma página ou um trecho do catálogo ficar incompleto, preservar a última revisão válida. Exibir os recortes documentados, como modalidade, período e limite de páginas. Dar tipos próprios a chamadas, portarias, anexos e outros materiais de referência para que os filtros distingam o que permite uma ação. O normalizador compartilhado hoje pode descartar linhas sem URL e colapsar IDs repetidos antes da validação final. PNCP, Horizon e Transferegov são exemplos de fontes com recortes intencionais. [Normalizador](../server/sources/shared.js#L62) · [PNCP](../server/sources/pncp.js#L6) · [Horizon](../server/sources/horizon.js#L26) · [Transferegov](../server/sources/transferegov.js#L5)

**Aceite.** Uma página ausente e uma queda suspeita de volume têm diagnóstico diferente de um catálogo vazio confirmado. A interface identifica a cobertura, o recorte e a última coleta de cada fonte. Com essa proteção, testar a fonte oficial da FAPEMIG como piloto de expansão, incluindo cronograma e retificações.

### 7. Ensaiar recuperação e reforçar as contas

Validar o destino da importação antes de gravar. Ensaiar a recuperação do Turso em ambiente descartável, mantendo cópias do catálogo separadas de contas, triagens e filas. Registrar a perda máxima aceitável e o tempo de recuperação. Para as contas, revisar a limitação de login e recuperação atrás do proxy e tornar atômica a emissão de links de redefinição diante de suspensão ou troca de e-mail concorrente. As cotas atuais ficam na memória do processo. O importador atual grava o catálogo antes de conferir se o destino contém contas. [Importação](https://github.com/matheusargolo/radar_oportunidades/blob/8144a529abb3b97fdc7af29bcfabb6e75a88aab4/server/cloud-import.js#L43) · [Limites de conta](../server/auth-routes.js#L40) · [Recuperação](../server/auth.js#L174)

**Aceite.** A validação de um destino inválido ocorre antes da gravação. O ensaio recupera identidades, permissões, triagens e alertas com SMTP isolado. Testes cobrem reinício do processo, redes compartilhadas, suspensão e troca de e-mail concorrente.

## Entrega 3 · Análises como carteira de pesquisa

### 8. Transformar decisões em acompanhamento

Criar uma visão **Acompanhadas** para abrir as chamadas priorizadas ou salvas independentemente da busca atual. Mostrar o próximo passo, prazo, condição pendente e estado arquivado. Permitir notas curtas como “confirmar parceiro” e “separar documentos”. Oferecer comparação de poucas chamadas por elegibilidade, prazo e esforço estimado pela própria pessoa. Hoje as decisões ficam na conta, mas reaparecem como filtros do conjunto de resultados visível. [Análises](../src/analysis.jsx#L121) · [Projeção por conta](../server/analysis.js#L28)

**Aceite.** Uma oportunidade acompanhada continua na carteira após trocar de área ou quando encerra. Se a conta deixar de ter acesso à fonte, aparecem apenas o estado e os dados pessoais que a conta pode consultar. A carteira destaca primeiro a próxima ação que ainda está ao alcance da pessoa.

### 9. Deixar claro o que mudou e por que merece atenção

Adicionar, com adesão explícita, avisos sobre prorrogação, reabertura, cancelamento e alterações materiais nas oportunidades acompanhadas. Registrar o lote de resultados e oferecer um link autenticado para o conjunto exato. Hoje o e-mail exibe até 50 oportunidades e aponta para o Painel, enquanto a deduplicação usa a identidade da oportunidade. Opcionalmente, permitir incluir um prazo confirmado no calendário depois de validar os fusos e as etapas. [Mensagem de alerta](../server/alert-message.js#L17) · [Histórico de itens vistos](../server/alert-repository.js#L101)

**Aceite.** Uma retificação que muda o prazo gera um aviso optativo, com a data anterior, a nova e a evidência. Alterações cosméticas ficam fora dessa notificação. Um lote de mais de 50 resultados pode ser aberto integralmente pela conta destinatária.

### 10. Melhorar a descoberta por área e a jornada de revisão

Permitir mais de uma busca salva por área e oferecer sugestões explícitas de termos em português e inglês. Usar filtros de tema, tipo e elegibilidade onde a evidência estiver estruturada. Criar um conjunto de buscas reais com chamadas esperadas para medir se as melhorias recuperam oportunidades relevantes. Incluir links autenticados por oportunidade e restaurar filtros ao voltar de um detalhe. Na interface, dar contexto de qual chamada pertence a cada controle de triagem e revisar foco, teclado e estados de vazios. [Busca atual](../server/opportunity-search.js#L17) · [Controles da triagem](../src/analysis.jsx#L64) · [Navegação](../src/main.jsx#L21)

**Aceite.** Buscas de áreas distintas podem ser retomadas. O conjunto de verificação inclui sinônimos e casos bilíngues. As sugestões ficam visíveis antes de mudar uma busca salva ou um alerta. Uma pessoa consegue abrir, comparar, marcar e retomar chamadas usando teclado e em tela de 375 px.

## Entrega 4 · Verificação de cada mudança e escala sob demanda

### 11. Automatizar os testes que ainda dependem de conferência manual

Adicionar uma verificação por mudança com testes offline, build e um fluxo autenticado no navegador. Cobrir fontes autorizadas, pesquisa, detalhe, triagem, restauração, perda e retomada de janela, falha parcial e SMTP incerto. Rodar um ensaio periódico com libSQL descartável para validar o caminho que o Render usa. Hoje há testes de API, catálogo e alertas, e o único workflow do repositório está dedicado à rotina noturna. [Testes](../test/) · [Workflow atual](https://github.com/matheusargolo/radar_oportunidades/blob/8144a52/.github/workflows/coleta-noturna.yml)

**Aceite.** Mudanças passam por uma verificação automatizada antes da publicação. O teste web passa com teclado, em tela estreita e com dados isolados. As falhas indicam qual comportamento regrediu.

### 12. Medir desempenho antes de mudar a arquitetura ou a API

Medir tamanho de resposta, tempo nas etapas de consulta, consumo do Turso e latência com serviço recém-acordado e aquecido. Na amostra local, 572 oportunidades de uma fonte geraram cerca de 1,86 MB de JSON antes de compressão. Hoje o cliente recebe o catálogo antes de paginar a exibição, e a gravação de uma triagem reconstrói a projeção para validar o acesso. Usar os números para decidir entre resumos paginados no servidor, detalhes sob demanda e reutilização de índices por revisão. Propor API v2 com ID canônico, cronograma e cursor por revisão quando houver integração com essa necessidade. [Análises no servidor](../server/analysis.js#L77) · [Catálogo remoto](https://github.com/matheusargolo/radar_oportunidades/blob/8144a529abb3b97fdc7af29bcfabb6e75a88aab4/server/cloud-catalog.js#L26) · [Contrato da API v1](api.md)

**Aceite.** Comparar a latência e os bytes por operação para perfis de poucas e muitas fontes. Busca, triagem e paginação preservam escopo, ordenação e autorização. Se houver API v2, uma coleta intercalada deixa o cursor estável dentro da revisão consultada e uma revogação de acesso vale na consulta seguinte.

## Sequência recomendada

1. Começar com o monitor da primeira rodada automática, a fila durável e a revalidação do navegador. Antecipar a correção que impede exibir um edital cancelado como aberto. Usar testes determinísticos desde esse primeiro lote.
2. Corrigir calendário e identidade em comparação paralela com o catálogo atual. Ensaiar a restauração antes de mudanças que alterem vínculos ou histórico.
3. Lançar a carteira de Análises com próximas ações. Acrescentar alertas de mudança depois que calendário, versões e fila estiverem estáveis.
4. Decidir sobre novos conectores, índices e API v2 usando cobertura, relevância, latência e demanda observadas.
