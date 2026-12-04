# Arquitetura da entidade Oportunidade

O Radar passa a identificar cada oportunidade com um ID próprio e a vincular a ela os registros dos portais que divulgam a mesma chamada. Os coletores preservam o vocabulário e os dados de cada portal. A tradução dá significado comum a esses dados para que o Painel, as abas, a busca, a API e os alertas consultem o mesmo catálogo.

Hoje o catálogo já compartilha campos como `title`, `objective` e `deadline`. A API identifica um resultado pela combinação de `sourceId` e `id`, e a Petrobras tem uma regra própria para reunir SIGITEC e Conexões. Esse formato é o ponto de partida da migração. [API v1](api.md) · [Catálogo atual](../server/store.js) · [Junção dos portais Petrobras](../server/petrobras-catalog.js)

## Da coleta à publicação

1. **Registrar a captura.** Cada coletor salva os registros da fonte com seus valores originais, os identificadores disponíveis, os endereços de origem e o instante da captura. A captura completa fica disponível para reprocessamento antes de avançar a versão pública da fonte.
2. **Traduzir cada registro.** Um tradutor por coletor aplica o contrato comum. Ele informa, por exemplo, se uma data encerra a etapa de inscrição, marca uma publicação ou se refere a um resultado. Cada valor traduzido aponta para a evidência de que foi extraído.
3. **Resolver a identidade e conciliar os fatos.** O catálogo vincula cada registro a uma oportunidade. Quando duas origens discordam sobre o mesmo fato, prevalece a evidência oficial vigente para aquele campo e aquela etapa. Uma fonte complementar pode preencher campos ausentes quando a evidência e o escopo são compatíveis.
4. **Publicar uma revisão consistente.** A publicação ativa a captura validada, suas traduções e seus vínculos no mesmo passo. Os consumidores leem a revisão publicada e calculam a disponibilidade na data da consulta, com as fontes que aquela conta ou operação pode acessar.

A marca de atualização da fonte corresponde à data da captura publicada. Reprocessar uma captura antiga conserva essa data para os alertas e produz uma revisão de tradução. Falha de coleta ou tradução preserva a revisão pública anterior e permite que as demais fontes avancem. Uma lista vazia confirmada pelo portal encerra a presença dos seus registros no catálogo ativo. Ausências em capturas válidas preservam o histórico e os identificadores já atribuídos.

## Identidade e reconciliação

- A **oportunidade** representa uma oferta ou edição com processo próprio de participação. Uma seleção comum com etapas sucessivas continua sob o mesmo ID. Edições distintas e processos de inscrição independentes têm IDs próprios, ainda que compartilhem programa ou título.
- A **origem** registra onde o Radar encontrou a publicação. Cada registro tem uma chave estável dentro do coletor. Fonte exibida, portal de coleta e órgão emissor têm funções diferentes. Petrobras pode agrupar SIGITEC e Conexões, e FomentaBR pode divulgar uma chamada emitida pela FAPEMIG.
- O vínculo já registrado dá continuidade ao item. Para criar um vínculo entre origens distintas, use um identificador oficial qualificado por emissor, série e edição, ou a mesma página oficial individual, com escopo e edição compatíveis. Título, texto e prazo semelhantes servem para localizar candidatos. Quando há ambiguidade, os registros conservam suas identidades até surgir evidência que permita conciliá-los.
- O ID do Radar é atribuído uma vez e persiste quando o título, o link ou o prazo muda. Uma retificação constitui nova evidência para a mesma oportunidade. Se duas oportunidades cadastradas forem posteriormente conciliadas, o ID mais antigo continua como referência e o outro resolve para ele. A relação com os IDs anteriores também é preservada para detalhes, importações e alertas.
- Uma retificação verificada prevalece na parte do edital que altera. Uma data mais recente de coleta indica quando o Radar observou o conteúdo. Se duas evidências igualmente fortes divergem, o campo conserva as alternativas e fica sinalizado para revisão. Quando a divergência impede confirmar se uma pessoa pode ingressar, a disponibilidade fica indeterminada.

## Catálogo publicado e acesso

O servidor aplica as fontes autorizadas antes de compor o resultado, indexar o texto, contar ou paginar. O filtro de fonte refaz essa seleção com as origens solicitadas. Assim, uma oportunidade aparece uma vez no Painel, e campos, links, contagens e metadados específicos de outros portais permanecem fora da resposta. Um documento oficial pode embasar o resultado quando estiver comprovadamente vinculado a uma origem permitida. A exploração mantém a consulta a uma fonte por vez e a associação aos respectivos registros.

O modo de desenvolvimento mantém `data/opportunities.json` e o bloqueio `opportunities.lock`. A revisão ativa e seus vínculos são publicados por gravação atômica. No SQLite de produção, os blocos compactados por fonte continuam como base para as capturas. A transação que publica a revisão atualiza os dados derivados, os vínculos e a marca da fonte. Ambos os caminhos comparam a revisão de base antes de publicar para impedir que uma captura atrasada substitua uma mais recente.

O backup de catálogo preserva os registros por fonte e pode levar os vínculos necessários para restaurar as identidades. O formato anterior continua legível. O armazenamento de contas, preferências e histórico de alertas segue seu próprio ciclo de persistência. [Contrato de dados](contrato-oportunidade.md) · [Plano de implementação](plano-implementacao-oportunidade.md)
