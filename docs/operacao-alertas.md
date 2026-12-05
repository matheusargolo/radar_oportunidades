# Operação do Radar no servidor próprio

## Estado da instalação em 5 de dezembro de 2026

O Radar está publicado em `https://radar-oportunidades.duckdns.org` e responde localmente em `127.0.0.1:3000`. O SQLite, o cron e o backup estão instalados. A restauração foi testada em um volume isolado. A rodada noturna de 4 de dezembro atualizou as 33 fontes. Em 5 de dezembro, o Google Apps Script aceitou um alerta de teste e o destinatário confirmou o recebimento do e-mail de configuração. A importação da base anterior está pendente.

## Publicação

Use `docker compose up -d --build` e consulte `docker compose ps`. Nesta instalação, `.env` inclui `compose.proxy.yaml`, define a URL HTTPS em `RADAR_BASE_URL` e habilita `RADAR_SECURE_COOKIE=1`.

O Nginx Proxy Manager inclui a configuração [do Radar](../scripts/nginx-radar.conf) via `/data/nginx/custom/http.conf`. O proxy encaminha para `radar-app:3000` pela rede interna `radar_proxy`. Se o contêiner do proxy for recriado, conecte-o novamente a essa rede com `docker network connect radar_proxy nginx_proxy_manager`. Antes de aplicar uma mudança ao Nginx, execute `docker exec nginx_proxy_manager nginx -t`.

O certificado Let's Encrypt fica no diretório persistente `/data/radar-certbot` do proxy. O cron executa [o renovador](../scripts/renew-radar-tls.sh) diariamente e recarrega o Nginx quando o certificado é renovado. Para testar a renovação, use `sh scripts/renew-radar-tls.sh --dry-run`.

## Envio pelo Gmail

Se a conta bloquear senhas de app, use Google Apps Script. No terminal do servidor, execute:

```sh
python3 scripts/configurar-gmail.py --web
```

O comando gera o código com uma chave de envio e mostra o que copiar. Na conta Gmail do Radar, abra [Google Apps Script](https://script.new), cole o código e publique em **Deploy → New deployment → Web app**. Escolha **Execute as: Me** e **Who has access: Anyone**. O Google pedirá autorização para enviar e-mails em nome da conta. Cole no terminal a URL de implantação que termina em `/exec` e informe o destino do teste. O web app responde a solicitações do Radar autenticadas pela chave exibida no código. Cole o código apenas no editor privado da conta.

O Google exibe a cota atual de destinatários em sua documentação. Um retorno de sucesso indica que `MailApp` aceitou a solicitação. Confirme o recebimento na caixa de destino. [Implantação no Apps Script](https://developers.google.com/apps-script/guides/web) · [Cotas por conta](https://developers.google.com/apps-script/guides/services/quotas)

Para uma conta Gmail com [senha de app](https://myaccount.google.com/apppasswords) disponível, use o modo SMTP:

```sh
python3 scripts/configurar-gmail.py
```

O comando pede a senha de app sem exibi-la, envia um e-mail de teste ao endereço informado e, após o aceite do Gmail, salva a configuração no `.env` com permissão `0600` e recria o contêiner do Radar. Confirme o recebimento na caixa de destino. A rotina noturna usará essa conta como remetente.

Para outro provedor, configure as variáveis SMTP no `.env` e recrie o contêiner. `email: unconfigured` indica que o transporte SMTP ainda precisa ser configurado.

## Verificação da API após publicar

Abra `/api/docs` e confira o carregamento da página e da especificação em `/api/openapi.json`. No Swagger, execute `GET /health/nightly` e verifique HTTP 200. Para validar o acesso autenticado, consulte `GET /api/v1/sources` com um token de teste e compare as fontes com as preferências da conta. [Guia de integração](api.md)

## Cron e saúde

Instale [`scripts/radar.cron`](../scripts/radar.cron) como `/etc/cron.d/radar-oportunidades`, com proprietário `root` e modo `0644`. Ajuste os caminhos absolutos se o checkout estiver fora de `/root/radar_oportunidades`. As saídas vão ao journal com a etiqueta `radar-oportunidades`.

A coleta e os alertas rodam das 21h às 22h59 de Brasília. A checagem roda às 23h05 de Brasília. Consulte `journalctl -t radar-oportunidades`, `GET /health/nightly` e, com uma conta administradora, `/api/admin/nightly?day=AAAA-MM-DD`. Compare `lastCompletedNight` com a data da rodada. Se `collection` for `partial`, confira quais portais falharam e quando atualizaram. `idle` significa que não houve envio necessário. `accepted` indica aceite pelo serviço de e-mail. Investigue `pending` e consulte o relay antes de decidir sobre envios `uncertain`.

A rotina avalia fontes seguidas e buscas salvas. O histórico de notificações por conta fica em `radar_alert_notified`, no mesmo snapshot SQLite. Entregas aceitas e tentativas de resultado incerto ficam registradas para evitar repetição, mesmo quando o usuário remove a regra que originou o e-mail.

## Backup e restauração

`scripts/backup.sh` guarda snapshots consistentes em `/var/lib/radar-oportunidades/backups`, verifica integridade e chaves estrangeiras e retém os arquivos por 30 dias. O host precisa do utilitário `sqlite3`. Guarde uma cópia adicional em armazenamento separado, com acesso restrito.

Para ensaiar uma restauração, use outro volume e o snapshot local. Para um corte real, pause as gravações e o cron de origem primeiro. O utilitário exige destino vazio e recusa sobrescrever `radar.sqlite`.

```sh
RADAR_DATA_VOLUME=radar_restore docker compose run --rm --no-deps \
  -v /caminho/backup.sqlite:/input/snapshot.sqlite:ro \
  app node server/restore.js /input/snapshot.sqlite
```

Se executar o restaurador diretamente fora do Docker, use Node.js 22.16 ou superior. Disponibilize o arquivo montado para leitura pelo usuário `node` do contêiner. Para um volume anterior com `accounts.sqlite` e `opportunities.json`, monte ambos e passe o catálogo JSON como segundo argumento. Compare as contas, fontes, identidades e estados de alertas com a origem antes de apontar usuários e habilitar o cron.
