# Arquitetura do Radar no servidor próprio

Arquitetura após a implantação local de 4 de dezembro de 2026. A primeira seção registra a instalação anterior, na revisão `8144a52`.

## Como o Radar funcionava antes

| Componente | Comportamento anterior |
| --- | --- |
| Aplicação | O servidor Node entrega o build React/Vite e a API na mesma origem. O Dockerfile usa Node 22, inclui Chromium e roda como usuário `node`. [Servidor](../server/index.js) · [Dockerfile](../Dockerfile) |
| Dados | O Render guardava contas, análises, alertas e catálogo no Turso. Em desenvolvimento, o Radar já usa `accounts.sqlite` para contas, análises e alertas e `opportunities.json` para o catálogo. O adaptador aceita URLs `file:` e o teste do catálogo em banco já usa um SQLite local por padrão. [Adaptador](../server/database.js) · [Teste de persistência](../test/sqlite-catalog.test.js) |
| Coleta | A coleta manual e a noturna usam os mesmos coletores. Falhas parciais preservam a última cópia válida. Finep, BID e Conexões para Inovação usam Chromium. Petrobras combina SIGITEC e Conexões, com controle de atualização por portal. [Catálogo](../server/store.js) · [Fontes](fontes.md) |
| Agendamento | O GitHub Actions acordava e monitorava o Render. A aplicação executava a coleta e os alertas no processo web entre 21h e 22h59 de Brasília. `npm run sync` atualiza somente o catálogo. [Rotina](../server/alerts.js) · [CLI de coleta](../server/sync.js) |
| E-mail | Nodemailer usa o SMTP configurado para alertas, convites, recuperação e confirmação de troca de endereço. A configuração Docker anterior usava Mailpit por padrão. Houve teste de entrega pendente por falta de SMTP em 2 de dezembro. [E-mail](../server/mail.js) · [Operação atual](operacao-alertas.md) |

O acompanhamento em **Análises** compara o catálogo atual com o ponto de controle salvo pelo usuário. Ele depende da coleta e da preservação das análises e dos IDs do catálogo. Os envios por e-mail são governados pelas buscas salvas em **Alertas**. [Persistência de análises](../server/analysis.js) · [Interface de análises](../src/analysis.jsx)

## Arquitetura instalada

| Componente | Configuração de produção |
| --- | --- |
| Aplicação | Docker Compose com a imagem do projeto. O Node escuta na porta `3000` do contêiner, com publicação em `127.0.0.1:3000` para operação no host. A mesma aplicação serve o Swagger em `/api/docs` e o contrato em `/api/openapi.json`. [Guia da API](api.md) |
| Acesso aos usuários | O Nginx Proxy Manager termina HTTPS na porta `443` para `radar-oportunidades.duckdns.org` e encaminha para `radar-app:3000` pela rede Docker interna `radar_proxy`. O proxy preserva o `Host` público. O aplicativo usa a URL pública em `RADAR_BASE_URL` e cookies seguros com `RADAR_SECURE_COOKIE=1`. |
| Banco local | O arquivo `/app/data/radar.sqlite` fica em um volume persistente local ao host. O banco usa `node:sqlite` com WAL e guarda o catálogo em SQL. As entradas web, de administração, coleta e rotina noturna usam o mesmo arquivo com `RADAR_STORAGE=sqlite`. Preservar a leitura dos backups JSON anteriores e o modo de desenvolvimento atual. |
| Rotina noturna | Cron do host chama uma execução avulsa do mesmo orquestrador, por meio do Compose. O processo web apenas atende HTTP. O cron executa o job no contêiner `app` via `docker compose exec`. O job usa o mesmo banco e a mesma configuração da aplicação. |
| E-mail de produção | Usar um relay SMTP com entrega real e remetente validado. Pode ser um serviço de e-mail existente da organização ou um relay SMTP operado neste servidor. Confirmar o caminho de entrega, TLS e recebimento externo antes de liberar a fila real. Reservar Mailpit para testes. |
| Backup e operação | Gerar cópias consistentes do SQLite fora do volume de produção, com acesso restrito e restauração ensaiada. Acompanhar a rotina via `/health/nightly`, `/api/admin/nightly` e logs do job. Os portais de origem e a entrega de mensagens a destinatários externos continuam sendo dependências de rede. |

## Condições observadas no host

- Docker Compose `v2.34.0` e cron estão ativos e habilitados. O Node do host é `v20.18.1`, abaixo do mínimo `22.13` do projeto. Use o ambiente Docker para build, testes e execução.
- O fuso do host é `America/New_York`. O cron instalado agenda pelo fuso do daemon. Dispare a verificação a cada minuto e deixe o job decidir se há execução pela hora de `America/Sao_Paulo`, sem alterar o relógio dos outros serviços.
- O Radar está publicado em loopback na porta `3000`. O Nginx Proxy Manager atende as portas `80` e `443` no host. O domínio público do Radar usa a porta `443` do proxy.
- O Compose limita a memória do contêiner a `768m` por padrão. Cada processo executa até duas coletas simultâneas e abre um Chromium por vez.

O roteiro de implementação, corte e verificação está no [plano de migração](plano-migracao-servidor-proprio.md).
