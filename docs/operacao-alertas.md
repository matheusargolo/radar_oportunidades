# Operação do Radar no servidor próprio

## Estado da instalação em 4 de dezembro de 2026

O Radar está publicado em `https://radar-oportunidades.duckdns.org` e responde localmente em `127.0.0.1:3000`. O SQLite, o cron e o backup estão instalados. A restauração foi testada em um volume isolado. A importação da base anterior e a entrega por SMTP real ainda estão pendentes. A primeira rodada noturna completa aguarda verificação.

## Publicação

Use `docker compose up -d --build` e consulte `docker compose ps`. Nesta instalação, `.env` inclui `compose.proxy.yaml`, define a URL HTTPS em `RADAR_BASE_URL` e habilita `RADAR_SECURE_COOKIE=1`.

O Nginx Proxy Manager inclui a configuração [do Radar](../scripts/nginx-radar.conf) via `/data/nginx/custom/http.conf`. O proxy encaminha para `radar-app:3000` pela rede interna `radar_proxy`. Se o contêiner do proxy for recriado, conecte-o novamente a essa rede com `docker network connect radar_proxy nginx_proxy_manager`. Antes de aplicar uma mudança ao Nginx, execute `docker exec nginx_proxy_manager nginx -t`.

O certificado Let's Encrypt fica no diretório persistente `/data/radar-certbot` do proxy. O cron executa [o renovador](../scripts/renew-radar-tls.sh) diariamente e recarrega o Nginx quando o certificado é renovado. Para testar a renovação, use `sh scripts/renew-radar-tls.sh --dry-run`.

Para enviar e-mails, configure as variáveis SMTP no arquivo `.env` com permissão `0600` e recrie o contêiner. Teste uma caixa controlada e confirme a chegada da mensagem. `email: unconfigured` indica que o transporte SMTP ainda precisa ser configurado.

## Cron e saúde

Instale [`scripts/radar.cron`](../scripts/radar.cron) como `/etc/cron.d/radar-oportunidades`, com proprietário `root` e modo `0644`. Ajuste os caminhos absolutos se o checkout estiver fora de `/root/radar_oportunidades`. As saídas vão ao journal com a etiqueta `radar-oportunidades`.

A coleta e os alertas rodam das 21h às 22h59 de Brasília. A checagem roda às 23h05 de Brasília. Consulte `journalctl -t radar-oportunidades`, `GET /health/nightly` e, com uma conta administradora, `/api/admin/nightly?day=AAAA-MM-DD`. Compare `lastCompletedNight` com a data da rodada. Se `collection` for `partial`, confira quais portais falharam e quando atualizaram. `idle` significa que não houve envio necessário. `accepted` indica aceite pelo SMTP. Investigue `pending` e consulte o relay antes de decidir sobre envios `uncertain`.

## Backup e restauração

`scripts/backup.sh` guarda snapshots consistentes em `/var/lib/radar-oportunidades/backups`, verifica integridade e chaves estrangeiras e retém os arquivos por 30 dias. O host precisa do utilitário `sqlite3`. Guarde uma cópia adicional em armazenamento separado, com acesso restrito.

Para ensaiar uma restauração, use outro volume e o snapshot local. Para um corte real, pause as gravações e o cron de origem primeiro. O utilitário exige destino vazio e recusa sobrescrever `radar.sqlite`.

```sh
RADAR_DATA_VOLUME=radar_restore docker compose run --rm --no-deps \
  -v /caminho/backup.sqlite:/input/snapshot.sqlite:ro \
  app node server/restore.js /input/snapshot.sqlite
```

Se executar o restaurador diretamente fora do Docker, use Node.js 22.16 ou superior. Disponibilize o arquivo montado para leitura pelo usuário `node` do contêiner. Para um volume anterior com `accounts.sqlite` e `opportunities.json`, monte ambos e passe o catálogo JSON como segundo argumento. Compare as contas, fontes, identidades e estados de alertas com a origem antes de apontar usuários e habilitar o cron.
