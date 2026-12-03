# Radar de Oportunidades

Catálogo em React com chamadas públicas, projetos e dados abertos. O **Painel** reúne oportunidades das fontes selecionadas no perfil. A aba **Petrobras** reúne SIGITEC e Conexões para Inovação em uma tabela com filtro por portal, ordenação e paginação. Clique no cartão ou no título da tabela para abrir os detalhes e acessar o registro original.

Acesse o [Painel do Radar de Oportunidades no Render](https://radaroportunidades.onrender.com/#painel).

## Rodar com Docker

```sh
docker compose up --build -d
```

Abra http://localhost:3000. Os dados ficam no volume `radar_oportunidades_data`. Para usar outro volume, defina `RADAR_DATA_VOLUME` no ambiente ou no arquivo local `.env`. Em instalações anteriores à troca de nome, pare o contêiner antigo antes de subir o novo e preserve o volume `aplicacao_oportunidades_petrobras_opportunities` ou copie seu backup para o volume novo.

## Publicação no Render com Turso

O serviço `radaroportunidades` roda no Render Free, em Virginia, com a imagem do `Dockerfile`. O Render publica automaticamente os commits da `main` e verifica a disponibilidade em `GET /api/session`. O banco Turso `radaroportunidades` guarda contas, preferências e catálogo entre reinícios. A primeira publicação importou a conta local e o catálogo de 35 fontes do volume Docker.

O serviço foi criado pela CLI do Render. O arquivo `render.yaml` registra a configuração para reproduzir a instalação como Blueprint. Para uma nova instalação, autorize o repositório privado `matheusargolo/radar_oportunidades` no Render e informe `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` na configuração do serviço. Use uma URL `libsql://` ou `https://`. Se começar com o banco vazio, defina `RADAR_INITIAL_ADMIN_EMAIL` e `RADAR_INITIAL_ADMIN_PASSWORD` com uma senha de pelo menos 14 caracteres. Depois que a primeira conta for criada, remova a senha inicial das variáveis do serviço. [Render](https://dashboard.render.com/) · [Turso](https://app.turso.tech/)

Para publicar uma alteração, rode `npm test` e `npm run build`, crie o commit e envie-o para `origin/main`. Acompanhe o deploy correspondente no serviço `radaroportunidades`. Quando estiver no ar, confira a resposta de `GET /api/session`, entre pelo site HTTPS e teste a alteração publicada. [Painel do Render](https://dashboard.render.com/) · [Radar publicado](https://radaroportunidades.onrender.com/#painel)

Para migrar outra instalação do Docker local para um Turso novo, configure as duas variáveis do Turso em `.env.turso` e rode a importação antes de criar o primeiro administrador. Use `--catalog-only` depois de `/app/data` para importar apenas o catálogo.

```sh
docker compose build app
docker run --rm --env-file .env.turso -v radar_oportunidades_data:/app/data radar_oportunidades node server/cloud-import.js /app/data
```

A importação preserva as contas, senhas e preferências. Cada pessoa entra novamente no novo endereço. Mantenha as credenciais no ambiente, fora do Git. Convites e recuperação por e-mail no Render exigem SMTP, por exemplo na porta 2525 com STARTTLS. O plano gratuito hiberna após inatividade e o primeiro acesso pode levar cerca de um minuto. Os coletores com navegador executam um por vez nesse ambiente. [Limites do Render](https://render.com/docs/free) · [Plano gratuito do Turso](https://turso.tech/pricing)

## Rodar sem Docker

Use Node.js 22.13 ou mais recente.

```sh
npm ci
npm run build
npm start
```

Abra http://localhost:3000. Para desenvolvimento com recarregamento automático, use `npm run dev` e abra http://localhost:5173. A API de desenvolvimento usa a porta 3000.

## Contas e recuperação de senha

Crie a primeira conta administradora com o e-mail e nome da pessoa responsável. A senha inicial gerada é exibida uma vez.

```sh
docker compose exec app node server/admin.js admin@example.test "Nome do administrador"
```

Na execução direta, use `npm run admin:create -- admin@example.test "Nome do administrador"`. As contas, preferências e sessões ficam em `accounts.sqlite` no diretório de dados. O arquivo JSON de oportunidades guarda apenas dados do catálogo.

No primeiro acesso, cada pessoa escolhe as fontes e o tema em **Preferências**. O Radar abre em modo escuro por padrão e guarda a escolha do tema no navegador. Em **Preferências → Configurações**, é possível editar o nome, atualizar a senha e solicitar a troca de e-mail. A troca de e-mail exige a senha atual e confirmação pelo novo endereço em até 30 minutos. Após confirmar, entre novamente.

Em **Explorar fontes**, qualquer pessoa autenticada pode selecionar e consultar uma fonte de cada vez. As abas do Radar, a atualização em lote e o backup seguem as fontes salvas em **Preferências**.

Em **Gestão de usuários**, administradores enviam, reenviam e cancelam convites. O link vale 72 horas e permite definir a senha uma vez. Quem usa **Criar conta** na tela de login aguarda a ação **Aprovar cadastro**. A gestão também permite promover, tornar pesquisador, suspender e reativar outras contas. A suspensão encerra as sessões existentes.

No Docker local, abra [Mailpit](http://localhost:8025) para ler convites, confirmações e links de recuperação enviados pela aplicação. Em uma instalação com envio real, configure `RADAR_SMTP_HOST`, `RADAR_SMTP_PORT`, `RADAR_SMTP_USER`, `RADAR_SMTP_PASSWORD` e `RADAR_MAIL_FROM`. Use `RADAR_SMTP_SECURE=1` para TLS desde a conexão ou `RADAR_SMTP_REQUIRE_TLS=1` para exigir STARTTLS. Com HTTPS, configure o endereço público em `RADAR_BASE_URL` e habilite `RADAR_SECURE_COOKIE=1`. Sem Docker, passe essas variáveis ao processo do Node.

Para habilitar envio real no Render Free, configure um remetente verificado e as credenciais do provedor no painel. Se o provedor oferecer SMTP na porta 2525, use `RADAR_SMTP_PORT=2525`, `RADAR_SMTP_SECURE=0` e `RADAR_SMTP_REQUIRE_TLS=1`. [Portas SMTP no Render](https://render.com/articles/can-i-send-email-over-smtp-from-render)

## Buscar no Painel

Depois de escolher suas fontes em **Preferências**, abra **Painel** no cabeçalho. O Painel pesquisa as oportunidades já coletadas e mostra, por padrão, aquelas que ainda aceitam propostas ou inscrições. Para incluir as demais, selecione **Todas as situações** em **Disponibilidade**. Cada card mostra a fonte e abre os detalhes com o link oficial.

O perfil fica à direita no cabeçalho e dá acesso a **Preferências**, **Gestão de usuários** para administradores e **Sair**. Em telas menores, use o seletor **Fontes** para navegar entre as abas. O menu do perfil também reúne as ações do Radar quando falta espaço no cabeçalho.

Use aspas para frases exatas, `E` ou `AND` para exigir termos, `OU` ou `OR` para alternativas, `-` ou `NÃO` para excluir e parênteses para agrupar. Use `fonte:`, `título:`, `código:` ou `status:` para limitar o termo a um campo. Abra **Operadores de busca** no Painel para ver exemplos.

```text
("energia solar" OU hidrogênio) -bolsa
fonte:Finep título:energia
```

A busca dá mais peso a termos que aparecem no título ou código. Entre oportunidades abertas com a mesma pontuação, os prazos mais próximos aparecem primeiro. Se houver fontes sem cópia, use **Atualizar minhas fontes** para incluir seus dados na busca.

## Análises

Na página **Análises**, salve buscas das suas áreas e compare as chamadas por prazo de entrada e condições de submissão. A carteira **Acompanhadas** reúne as decisões Priorizar e Acompanhar mesmo quando você muda de busca. Registre a próxima ação e ative o acompanhamento de alterações para ver novos prazos ou situações na carteira. O esforço é uma estimativa pessoal, e a triagem fica salva na conta. Use o alerta da busca para receber novas oportunidades por e-mail.

## Alertas por e-mail

Em **Preferências → Alertas por e-mail**, digite a busca, escolha os filtros e use **Criar alerta**. Você também pode executar a busca no Painel e clicar em **Salvar busca como alerta**. Cada conta pode cadastrar até 10 buscas. O Radar usa as fontes atuais do perfil e envia para o endereço cadastrado na conta. O primeiro e-mail inclui os resultados já disponíveis nas fontes verificadas. Os próximos chegam quando a busca encontra uma oportunidade inédita no histórico daquele alerta. Cada e-mail lista até 50 oportunidades e mostra o total encontrado.

O e-mail apresenta a busca salva, os filtros e as fontes consultadas. Os resultados aparecem por fonte, com prazo, disponibilidade, link oficial e um trecho do objetivo quando disponível. Se o catálogo traz apenas a modalidade, o e-mail pode exibí-la como contexto. A mensagem também inclui uma versão em texto simples.

A rotina começa na janela das 21h às 22h, no horário de Brasília. O GitHub Actions acorda o Render Free às 21h03 e mantém o serviço ativo durante a coleta. A rotina também roda com `npm start` ou no Docker enquanto o servidor estiver ativo. A variável `RADAR_NIGHTLY=0` desativa a rotina no processo. No Render, a tabela `radar_catalog` registra o horário da última coleta bem-sucedida por portal. A atualização manual usa a mesma persistência.

Uma falha de coleta conserva a cópia anterior para consulta e adia a avaliação daquela fonte até uma próxima coleta bem-sucedida. Se a busca ainda não tem histórico daquela fonte, a primeira coleta após a recuperação estabelece uma referência para as próximas noites. Petrobras exige cópias atualizadas dos dois portais para compor os resultados do alerta. O histórico permanece quando uma oportunidade some e reaparece. O Radar tenta novamente durante a janela se o SMTP rejeitar temporariamente a mensagem. Em caso de entrega incerta, o envio fica registrado e é preservado para evitar duplicatas. Sem SMTP, a coleta continua e os alertas aguardam a configuração do remetente.

Consulte o [guia de operação](docs/operacao-alertas.md) para verificar a saúde, as coletas e os envios de cada noite.

## API de oportunidades

Integre outro sistema usando a API de leitura `GET /api/v1/opportunities`. A API usa um token da conta, aplica as fontes do perfil e aceita os operadores de busca do Painel. A [documentação da API](docs/api.md) traz configuração, exemplos e o contrato das respostas.

## Importar e atualizar

Na primeira abertura de uma fonte, o Radar lê a cópia salva e consulta o portal apenas se essa cópia ainda não existir. O navegador guarda os catálogos visitados para reutilizá-los ao trocar de aba ou reabrir a página com o mesmo acesso. Use **Atualizar fonte** na aba para consultar um portal novamente ou **Atualizar minhas fontes** para atualizar as fontes do perfil. A coleta em lote limita a concorrência e preserva a cópia de cada fonte que falhar. Pelo terminal, use `npm run sync` ou `docker compose exec app node server/sync.js`.

Cada fonte tem uma cópia e uma data de atualização próprias. Quando uma coleta falha, a aplicação mantém os dados já salvos daquela fonte e incorpora os resultados das fontes que responderam. A tradução reúne as republicações do mesmo edital sob um ID do Radar e mantém suas origens. O Painel e as abas usam os mesmos cartões, tabela e cronograma. A disponibilidade considera a etapa de ingresso, o calendário e a situação divulgada pela fonte. [Arquitetura da Oportunidade](docs/arquitetura-oportunidade.md)

Ao selecionar **Petrobras** nas Preferências, o Radar consulta SIGITEC e Conexões para Inovação. A aba oferece um filtro por portal. Cada portal tem sua própria cópia no backup, preservada quando apenas o outro responde. A API v1 mantém a representação e os identificadores documentados.

Use **Exportar JSON** para baixar `radar-oportunidades.json` com as oportunidades já coletadas das fontes do perfil. A exportação contém apenas dados do catálogo. Para restaurar em uma instalação local, salve o arquivo como `data/opportunities.json` ou no diretório definido em `DATA_DIR`. O backup da versão anterior é lido automaticamente e o arquivo em disco continua disponível até a primeira sincronização bem-sucedida.

Use `npm run sync -- --reprocess` para traduzir novamente os registros já publicados, preservando suas datas de coleta.

## Coletores com navegador

Finep, Conexões para Inovação e BID usam o navegador para ler o conteúdo renderizado. A imagem Docker inclui Chromium. Na execução direta, use Chrome, Edge ou Chromium instalado, ou configure o caminho do executável em `RADAR_CHROME`. A Finep percorre as páginas, o que pode levar alguns minutos.

## Adicionar uma fonte

As próximas integrações e os links dos portais estão na [mapa de portais e pontos de coleta](docs/fontes.md).

1. Crie um módulo em `server/sources/` com o contrato descrito no [AGENTS.md](AGENTS.md).
2. Registre o coletor em `server/sources/index.js` e a visualização correspondente em `src/sources/index.jsx`.
3. Cubra o normalizador e a paginação da fonte com testes offline e execute `npm test` e `npm run build`.
4. Inicie a aplicação e clique em **Atualizar fonte**. O catálogo, o filtro de fonte e a exportação já usam o registro de fontes.

## Testes

```sh
npm test
npm run build
npm run test:browser
```
