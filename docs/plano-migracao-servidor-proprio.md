# Plano de migração para o servidor próprio

O SQLite, o Compose, o cron e os scripts de backup e restauração foram implementados na branch `desenvolvimento`. O domínio HTTPS do Radar está ativo. O corte da instalação anterior ainda depende do acesso à base de origem e da configuração do SMTP. [Arquitetura](arquitetura-servidor-proprio.md) · [Estado da instalação](operacao-alertas.md)

## 1. Preparar e ensaiar em ambiente isolado

1. Criar o modo explícito de SQLite de produção e resolver o caminho do banco em um ponto comum. Manter o diretório do volume gravável pelo usuário `node`, inclusive para os arquivos auxiliares do WAL. Validar a abertura do banco na inicialização e usar o mesmo diretório e configuração no web, na CLI de administração e nos jobs.
2. Preparar a configuração Compose de produção com volume persistente, reinício do web, porta local `3000`, configuração do proxy e SMTP explícito. Usar outra configuração e volume descartável no ensaio, com Mailpit ou SMTP de teste. Manter credenciais e cópias de dados em arquivos de acesso restrito, fora do repositório e da imagem.
3. Extrair de `scheduleAlerts` uma execução avulsa que reutilize a rotina existente. Preservar a janela das 21h às 22h59 de Brasília, a janela de recuperação, os limites de coleta, a avaliação só com cobertura válida, as retentativas SMTP e a concessão no banco. Devolver um resultado que permita ao cron registrar falhas. Manter `npm run sync` disponível para coleta manual. [Rotina atual](../server/alerts.js) · [Estado da rotina no banco](../server/alert-repository.js)
4. Preparar o cron com caminhos absolutos e `flock` em caminho estável no host, deixando o próximo disparo sair rapidamente se já houver job em execução. Checar a janela de Brasília antes de chamar o job no contêiner `app` e novamente na CLI. Usar a concessão do banco para retomar uma rodada interrompida, inclusive após reinício. Validar escritas concorrentes entre a coleta manual e a noturna no SQLite, com dados de teste e Chromium instalado.
5. Obter um snapshot SQLite compatível da origem e usar `server/restore.js` para validar e instalar a cópia em um volume vazio. Manter BLOBs e chaves estáveis. Preparar backup consistente do SQLite via operação de snapshot do banco ou com as conexões fechadas e WAL consolidado. Ensaiar a restauração em outro volume.

## 2. Definir e validar o que migra

| Dados | Verificação |
| --- | --- |
| Usuários e API | Copiar contas, sessões, convites, solicitações de recuperação e troca de e-mail, limites de requisição e tokens de API. Preservar IDs, hashes, prazos, papéis, estados de aprovação/suspensão e preferências. Testar login e acesso com um token de teste. Se mudar o domínio, os usuários entrarão novamente. Revisar links de convite, recuperação e confirmação já emitidos para redirecionar ou reemitir conforme o acesso ao endereço antigo. |
| Catálogo | Copiar as três tabelas `radar_catalog*`, incluindo blocos binários, capturas e identidade (`@opportunity-identity`). Comparar fontes, datas de coleta, contagens e dados por fonte, IDs canônicos e aliases. Verificar os dois portais de Petrobras separadamente. |
| Análises | Copiar as tabelas `radar_analysis_*`. Testar área, buscas salvas, triagem, anotações e acompanhamento com as mesmas oportunidades e fontes autorizadas. |
| Alertas | Copiar as tabelas `radar_alert_*` por inteiro, incluindo regras, `last_run`, oportunidades já vistas, cobertura, fila, lotes, noites e eventos. Comparar totais por estado. Pendências de noites anteriores serão reavaliadas antes do envio e usam a URL atual ao regenerar a mensagem. Tratar estado `sending` como entrega em trânsito ou incerta e conferir o SMTP antes de qualquer reenvio. |

Comparar contagens e checagens de conteúdo entre origem e destino, executar `PRAGMA integrity_check` e `PRAGMA foreign_key_check` e registrar o resultado sem dados de conta ou conteúdo de mensagens. A exportação da interface é filtrada pelo perfil. O importador anterior migrava no sentido local → Turso. O utilitário de restauração recebe uma cópia SQLite integral. Para uma migração de produção, é necessário acesso à origem para obter uma cópia integral. [Exportação no servidor](../server/index.js#L128) · [Restauração local](../server/restore.js)

## 3. Realizar o corte

1. Confirmar acesso de administração ao Render, leitura do Turso, domínio/HTTPS e caminho SMTP com remetente válido. Provar antes do corte que o SMTP escolhido entrega a uma caixa controlada e que a nova URL funciona para os links. Revisar a quantidade e o estado de mensagens pendentes herdadas.
2. Fora da janela noturna de Brasília, pausar as escritas no Render e o agendamento que o acorda. Confirmar o encerramento do worker antigo e o estado dos envios em trânsito. Preservar uma cópia da origem e registrar quando ficaram suspensas as gravações.
3. Gerar a cópia final, validar os dados e promover o arquivo verificado ao volume de produção. Subir o web local e manter o cron desligado no destino da migração durante a validação. Conferir porta, proxy, HTTPS, sessão, dados, acesso autenticado, API e `/health/nightly`. Confirmar persistência após recriar o contêiner com o mesmo volume.
4. Direcionar usuários e integrações para a URL aprovada. Habilitar o cron local após validar a fila e confirmar que o Render segue sem gravar. Acompanhar uma rodada real, o destino dos alertas e a próxima rodada para verificar deduplicação. Atualizar o README, `AGENTS.md` e o guia de operação na implementação, junto com a transição da rotina antiga do GitHub Actions.

## 4. Aceitar e operar

- **Aplicação e banco.** Executar `npm test`, `npm run build` e `npm run test:browser` em ambiente com Node 22 e navegador compatível. Testar login, aprovação, preferências, Painel, detalhes, análises, permissões e API de leitura. Restaurar um backup em volume separado e repetir as checagens de integridade.
- **Coleta.** Testar atualização manual e noturna no mesmo banco. Conferir as fontes que usam Chromium e registrar a duração e as falhas por portal. Exercitar falha parcial, preservação da última cópia válida, retomada do job e ausência de rodadas sobrepostas. Validar que o cron dispara na janela de Brasília mesmo com o fuso do host diferente.
- **E-mail.** Confirmar recebimento real de um alerta e abertura do lote em **Análises** na URL de produção. Testar convite, recuperação e confirmação de troca de e-mail com contas controladas. Repetir a busca sem novidades e conferir que ela não reenvia resultados. Testar falha temporária e entrega incerta em ambiente isolado.
- **Operação diária.** Agendar uma checagem local de `/health/nightly` após o fim da janela. Registrar falha se `lastCompletedNight` estiver atrasado ou o e-mail estiver `pending`, `uncertain` ou `unconfigured`. Em coleta parcial, usar `/api/admin/nightly` para identificar fontes e comparar a data de atualização. Guardar logs com rotação e configurar backup periódico do SQLite com retenção e verificação de restauração. Registrar a porta local, a URL pública, a versão implantada e os resultados do aceite.

## Retorno em caso de falha

Enquanto a cópia local estiver intacta desde a importação, parar o cron local e retirar o web novo de serviço antes de reativar o Render. Se o SQLite já tiver recebido alterações ou o job tiver tentado enviar e-mails, congelar o destino e preservar uma cópia atual. Preferir reverter para uma imagem compatível com o banco local. Para voltar ao Turso, reconciliar primeiro usuários, preferências, catálogo e estado dos alertas e das entregas. Reativar um único web e um único agendador de produção após validar qual cópia está atualizada.
