# Contrato de dados da Oportunidade

O contrato distingue o que um portal informou, o que o Radar consolidou e o que uma consulta pode exibir. Os nomes abaixo são do modelo interno. A API v1 mantém a representação descrita no contrato público. [API v1](api.md) · [Arquitetura](arquitetura-oportunidade.md)

## Captura e evidência

| Dado | Regra |
| --- | --- |
| Identidade do registro | `collectorId` e `externalId` formam a chave de origem. Prefira a chave publicada pelo portal. Quando ausente, use uma chave determinística específica do coletor, com vínculo persistido se a URL mudar. `sourceId` identifica a fonte pública usada nas Preferências. |
| Captura | Identificador da revisão, instante da captura, versão do formato, URL encontrada e os valores de origem necessários para reprodução. A revisão publicada indica separadamente quando a tradução foi validada. |
| Evidência traduzida | Campo do contrato, valor normalizado, chave do registro, revisão, localização na origem e texto original quando disponível. Indica o caráter oficial da evidência e, se informado, a versão ou data do ato que publicou ou retificou o dado. |
| Compatibilidade | A importação lê os registros disponíveis nos backups v1 e v2. Quando a origem perdeu precisão, usa-se o dado legado como evidência e preserva-se a ausência dos campos irrecuperáveis. |

## Campos consolidados

| Campo | Forma e significado |
| --- | --- |
| `id` | Identificador opaco e persistente atribuído pelo Radar. Vínculos de origem e IDs anteriores resolvem para esse ID. |
| `officialIdentifiers`, `issuers` | Códigos oficiais com emissor, série e edição quando identificáveis, e organizações responsáveis pelo edital. O código pode se repetir sob outro emissor ou edição. |
| `title`, `summary`, `description` | Título, resumo e descrição publicados ou extraídos dos documentos. O título é obrigatório. A descrição completa pode ser complementada pelo carregamento de detalhes com a URL validada pelo coletor. |
| `kind`, `modalities`, `topics`, `eligibility`, `scope` | Tipo, modalidades, temas, requisitos e abrangência. Preserve o texto publicado quando o significado ainda não couber num campo estruturado. |
| `links` | Endereços públicos HTTP ou HTTPS, tipados como página oficial, submissão, edital, anexo, retificação ou republicação. Suportam rótulo e evidência próprios. |
| `funding` | Valores com moeda, tipo e escopo. Diferencie orçamento total, teto por proposta, faixa e contrapartida quando informados. |
| `participation`, `timeline` | Regime de participação, janelas de inscrição ou submissão e demais marcos. Cada etapa tem referências próprias para prazo, dependências e destinatário quando conhecidos. |
| `publishedStatus`, `origins`, `attributes` | Situações publicadas, origens ativas e atributos específicos de cada portal. Estes últimos preservam os dados que complementam o modelo comum e ficam associados à sua origem. |

Campos singulares sem informação usam `null`. Coleções sem ocorrências usam listas vazias. Indicação expressa de fluxo contínuo, valor ausente e conflito registrado têm significados diferentes. A situação calculada pode ser acompanhada da evidência que a sustenta.

## Datas, etapas e disponibilidade

Cada marco tem tipo, etapa ou modalidade, data e evidência. As janelas têm ID estável dentro da oportunidade, início e fim quando informados e referências a etapas anteriores quando exigidas. Cada data mantém seu valor, sua precisão e o fuso conhecido. O tipo diferencia ações do proponente, como enviar uma proposta, de ações da organização, como divulgar o resultado ou emitir uma manifestação.

| Valor publicado | Interpretação |
| --- | --- |
| Prazo, limite de submissão ou data de envio | Fim da janela quando o texto indicar o último momento para enviar naquela etapa. Uma data de envio já efetuado descreve outro fato. |
| Data sem hora | Dia de calendário no formato `AAAA-MM-DD`, inclusivo no fuso oficial ou na convenção documentada do coletor. Quando o fuso é indispensável e desconhecido, a vigência fica indeterminada. |
| Data e hora com fuso ou deslocamento | Instante exato com representação ISO 8601 e referência à forma publicada. A exibição preserva a precisão da fonte. Se a fonte fornece hora local, aplique o fuso conhecido antes de comparar instantes. |
| Fluxo contínuo | Regime explícito que pode estar aberto sem prazo final. A falta de uma data, por si só, mantém o prazo desconhecido. |
| Prazo de fase posterior | Próxima ação para quem cumpre o pré-requisito. O marco aparece no cronograma mesmo depois de terminar a entrada de novos proponentes. |

O cálculo recebe um instante de referência. Uma suspensão ou um cancelamento oficial vigente prevalece sobre as datas. A oportunidade está aberta para novos proponentes quando alguma janela de ingresso está aberta. A confirmação expressa da fonte pode sustentar abertura sem uma data final, como em uma lista oficial de editais abertos. Os demais estados distinguem entrada futura, processo em andamento após fechar o ingresso, encerramento e situação indeterminada. O filtro padrão do Painel e o modo de alertas de oportunidades abertas usam o estado de ingresso.

O prazo exibido como principal é o da janela de ingresso aplicável. Quando a entrada fecha e o processo segue, os próximos marcos aparecem com seus rótulos e condições. Quando uma mesma seleção oferece modalidades de entrada com prazos diferentes, o cartão apresenta o primeiro prazo vigente e o detalhe mantém as demais janelas.

## Exemplo HubMG Gov

A chamada FAPEMIG/SEDE 018/2026 reúne as republicações de FomentaBR e Atlas quando ambas apontam para o mesmo edital. A retificação sustenta o envio de proposta prévia até **11/12/2026**, a manifestação do órgão até **18/12/2026** e a submissão completa até **23/12/2026**. O valor antigo de **09/12/2026** permanece rastreável. Depois do dia 11, as etapas seguintes são exibidas como ações do órgão ou de participantes que já cumpriram a etapa de ingresso. [Página oficial](https://fapemig.br/oportunidades/chamadas-e-editais/chamada-fapemig-sede-018-2026-hubmg-gov-resolucao-de-desafios-publicos-por-meio-de-inovacao-aberta) · [Cronograma retificado](https://prd.site.fapemig.br/difusao-do-conhecimento/imprensa/noticias-e-eventos/hubmg-gov-edital-de-inovacao-aberta-do-governo-de-minas-tem-prazos-prorrogados)
