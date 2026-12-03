# Operação da coleta e dos alertas

## Verificação diária

O GitHub também verifica a rodada às 22h12 de Brasília. O Radar pode retomar uma rodada pendente durante a hora seguinte à janela principal. O campo `lastCompletedNight` identifica a última rodada que terminou. O painel de administração registra o tempo de coleta e as falhas por portal.

1. Abra a última execução agendada de **Coleta noturna do Radar**. O workflow acorda o serviço às 21h03 de Brasília, acompanha a coleta e arquiva as verificações em `logs/radar/health.jsonl` por 30 dias. Uma execução manual fora da janela das 21h às 22h verifica o site e registra o estado atual. [GitHub Actions](https://github.com/matheusargolo/radar_oportunidades/actions/workflows/coleta-noturna.yml)
2. Verifique se a resposta de `GET /api/session` tem o campo `user` e se `GET /health/nightly` mostra a data esperada e `status: complete` após a janela. Coletores sem cópia nova aparecem como `collection: partial`. [Sessão do Radar](https://radaroportunidades.onrender.com/api/session) · [Saúde noturna](https://radaroportunidades.onrender.com/health/nightly)
3. Com sessão de administrador, abra `/api/admin/nightly?day=AAAA-MM-DD` para consultar os eventos detalhados daquela noite. O evento `collection` lista as fontes sem atualização bem-sucedida. Compare com a última atualização de cada portal em `radar_catalog.synced_at`. A tabela `radar_alert_health` guarda eventos dos últimos 30 dias, sem endereços, consultas de usuários ou conteúdo de mensagens.
4. Leia o estado `email`. `idle` indica que nenhum envio foi necessário e `accepted` indica aceitação pelo SMTP. `pending` indica mensagem pendente de envio. Confira os eventos `mail-retry` e `mail-rejected` se esse estado persistir até o fim da janela. `uncertain` indica que o envio pode ter chegado ao provedor. Consulte os logs do provedor antes de tentar outro envio. `unconfigured` exige configurar credenciais SMTP e um remetente verificado no Render.

## Evidências de teste

Avisos pendentes podem atravessar a virada do dia. Antes de entregar um aviso de uma rodada anterior, o Radar verifica novamente o perfil, a cobertura e as condições da busca. Os e-mails novos oferecem um link privado para o lote em Análises. A fila distingue nova tentativa, recusa, incerteza, aceite e cancelamento.

Os arquivos locais em `logs/radar/` ficam fora do Git. O teste de produção de 2 de dezembro de 2026 está registrado nessa pasta e no evento `production-test` do Turso. A busca da FAPESP encontrou nove oportunidades. O envio ficou pendente porque o serviço estava sem SMTP. Depois de configurar o remetente, confira um evento `mail-accepted` na próxima rodada e confirme o recebimento com Matheus. Em uma rodada posterior com os mesmos resultados, espere ausência de novos envios.

Em desenvolvimento, rode `npm test`. A suíte usa um SMTP local para verificar o primeiro e-mail, a ausência de duplicatas e o envio apenas de inclusões após recuperação de fonte.
