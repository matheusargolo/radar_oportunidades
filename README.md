# Radar de Oportunidades

Catálogo em React com chamadas públicas, projetos e dados abertos. O **Painel** reúne oportunidades das fontes selecionadas no perfil. A aba **Petrobras** reúne SIGITEC e Conexões para Inovação em uma tabela com filtro por portal, ordenação e paginação. Clique no cartão ou no título da tabela para abrir os detalhes e acessar o registro original.

## Rodar com Docker

```sh
docker compose up --build -d
```

Abra http://localhost:3000. O Compose publica a aplicação em loopback e guarda o SQLite em `/app/data/radar.sqlite` no volume `radar_oportunidades_data`. Defina `RADAR_PORT` ou `RADAR_DATA_VOLUME` no ambiente ou em `.env` para personalizar a instalação.

Em produção, configure o cron, o SMTP, o proxy HTTPS e os backups conforme o [guia de operação](docs/operacao-alertas.md). Para migrar dados anteriores, restaure a cópia integral antes de abrir a aplicação pela primeira vez. Consulte o [plano de migração](docs/plano-migracao-servidor-proprio.md).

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

Na execução direta, use `npm run admin:create -- admin@example.test "Nome do administrador"`. Por padrão, a execução direta guarda as contas em `accounts.sqlite` e o catálogo em `opportunities.json`. O Docker Compose usa `radar.sqlite` para ambos. A CLI cria a primeira conta administradora. Para adicionar outro administrador, crie a conta e promova-a em **Gestão de usuários**.

No primeiro acesso, cada pessoa escolhe as fontes e o tema em **Preferências**. O Radar abre em modo escuro por padrão e guarda a escolha do tema no navegador. Em **Preferências → Configurações**, é possível editar o nome, atualizar a senha e solicitar a troca de e-mail. A troca de e-mail exige a senha atual e confirmação pelo novo endereço em até 30 minutos. Após confirmar, entre novamente.

As abas, o Painel, a atualização em lote e o backup usam as fontes salvas em **Preferências**. Use **+** na barra de fontes para editar essa seleção em um modal. No computador, a barra abre ao passar o mouse sobre **Fontes**. O alfinete mantém as abas abertas e guarda a escolha neste navegador. No celular, o **+** fica dentro de **Fontes**.

Em **Gestão de usuários**, administradores enviam, reenviam e cancelam convites. O link vale 72 horas e permite definir a senha uma vez. Quem usa **Criar conta** na tela de login aguarda a ação **Aprovar cadastro**. A gestão também permite promover, tornar pesquisador, suspender e reativar outras contas. A suspensão encerra as sessões existentes.

Para enviar pelo Gmail via Apps Script, siga o [guia de configuração](docs/operacao-alertas.md#envio-pelo-gmail).

Configure `RADAR_SMTP_HOST`, `RADAR_SMTP_PORT`, `RADAR_SMTP_USER`, `RADAR_SMTP_PASSWORD` e `RADAR_MAIL_FROM` para convites, recuperação, confirmação e alertas. Use `RADAR_SMTP_SECURE=1` para TLS desde a conexão ou `RADAR_SMTP_REQUIRE_TLS=1` para exigir STARTTLS. Com HTTPS, configure a URL pública em `RADAR_BASE_URL` e habilite `RADAR_SECURE_COOKIE=1`.

Abra **Tutorial** na tela de entrada ou na navegação do Radar. O guia mostra a interface em uso com dados de demonstração e acompanha o tema claro ou escuro. Ele explica a seleção de fontes, a busca, as decisões e o gráfico, os alertas por e-mail, a navegação no celular e a consulta pelo Swagger.

## Buscar no Painel

Depois de escolher suas fontes em **Preferências**, abra **Painel** no cabeçalho. O Painel pesquisa as oportunidades já coletadas e mostra, por padrão, aquelas que ainda aceitam propostas ou inscrições. Para incluir as demais, selecione **Todas as situações** em **Disponibilidade**. Cada card mostra a fonte e abre os detalhes com o link oficial.

O perfil fica à direita no cabeçalho e dá acesso a **Preferências**, **Gestão de usuários** para administradores e **Sair**. No celular, a barra inferior dá acesso ao Painel, às Fontes, às Análises e ao Tutorial. Abra **Fontes** para buscar os portais do seu perfil pelo nome. O menu do perfil também reúne as ações do Radar quando falta espaço no cabeçalho.

Use aspas para frases exatas, `E` ou `AND` para exigir termos, `OU` ou `OR` para alternativas, `-` ou `NÃO` para excluir e parênteses para agrupar. Use `fonte:`, `título:`, `código:` ou `status:` para limitar o termo a um campo. Abra **Operadores de busca** no Painel para ver exemplos.

```text
("energia solar" OU hidrogênio) -bolsa
fonte:Finep título:energia
```

A busca dá mais peso a termos que aparecem no título ou código. Entre oportunidades abertas com a mesma pontuação, os prazos mais próximos aparecem primeiro. Se houver fontes sem cópia, use **Atualizar minhas fontes** para incluir seus dados na busca.

## Análises

Na página **Análises**, salve buscas das suas áreas e compare as chamadas por prazo de entrada e condições de submissão. As abas **Priorizadas**, **Acompanhadas** e **Descartadas** mostram as oportunidades de cada decisão mesmo quando você muda de busca. O esforço é uma estimativa pessoal, e a triagem fica salva na conta. Use o alerta da busca para receber novas oportunidades por e-mail.

Use o menu **Ações** no cartão ou no modal de detalhes para priorizar, acompanhar ou descartar uma oportunidade. Na tabela, use os ícones na última coluna. As escolhas ficam salvas na conta, inclusive em fontes fora do perfil.

As listagens mostram primeiro as oportunidades priorizadas, depois as acompanhadas, as que ainda estão sem decisão e, por último, as descartadas.

Cada oportunidade admite uma decisão por conta. Selecione novamente a decisão ativa para removê-la. Em **Gráfico**, as oportunidades priorizadas e acompanhadas com esforço estimado aparecem em pontos, com esforço alto à esquerda e baixo à direita. Em cada espaço, prazos mais próximos aparecem mais acima; clique no ponto para ver os detalhes. As oportunidades sem esforço aparecem abaixo do gráfico.

Nas fontes e no Painel, alterne entre cartões e tabela e escolha 24, 48 ou 96 itens por página. O botão de informação junto ao nome da fonte abre sua descrição e o site oficial. As setas esquerda e direita do teclado permitem navegar entre fontes. A navegação lê o catálogo local; a coleta ocorre por solicitação ou na rotina noturna.

## Alertas por e-mail

Em **Preferências → Alertas por e-mail**, digite a busca, escolha os filtros e use **Criar alerta**. Você também pode executar a busca no Painel e clicar em **Salvar busca como alerta**. Cada conta pode cadastrar até 10 buscas. O Radar usa as fontes atuais do perfil e envia para o endereço cadastrado na conta. O primeiro e-mail da busca pode incluir resultados já disponíveis. O e-mail de busca lista até 50 oportunidades e vincula o lote completo no Radar.

Na aba de qualquer fonte, clique em **Seguir** para receber as oportunidades encontradas após o início do acompanhamento, em qualquer situação. Quando ainda não há cópia local, a primeira coleta estabelece a referência. Para cancelar, use **Seguindo** na fonte ou acesse **Preferências → Fontes seguidas**.

Os assuntos e os corpos dos e-mails identificam os alertas de busca e as novidades de fontes seguidas. O Radar registra as oportunidades por conta para evitar repetir avisos. Se uma mesma oportunidade inédita corresponder a uma fonte seguida e a uma busca na mesma rodada, a fonte seguida tem prioridade.

O alerta de busca apresenta a busca salva, os filtros e as fontes consultadas. Os dois tipos de e-mail mostram prazo, disponibilidade, link oficial e um trecho do objetivo quando disponível. Se o catálogo traz apenas a modalidade, o e-mail pode exibi-la como contexto. Lotes grandes trazem uma prévia e o link para a lista completa. A mensagem também inclui uma versão em texto simples.

O cron do servidor chama a rotina entre 21h e 22h59, no horário de Brasília. A tabela `radar_catalog` registra a última coleta bem-sucedida por portal. A atualização manual usa a mesma persistência.

Uma falha de coleta conserva a cópia anterior para consulta e adia a avaliação do portal até uma próxima coleta bem-sucedida. Se a busca ainda não tem histórico daquele portal, a primeira coleta após a recuperação estabelece uma referência para as próximas noites. Petrobras pode ter novidades de um portal enquanto a coleta do outro está pendente. O histórico permanece quando uma oportunidade some e reaparece. O Radar tenta novamente durante a janela se o provedor rejeitar temporariamente a mensagem. Em caso de entrega incerta, o envio fica registrado para evitar duplicatas. Sem configuração de e-mail, a coleta continua e os alertas ficam na fila.

Consulte o [guia de operação](docs/operacao-alertas.md) para verificar a saúde, as coletas e os envios de cada noite.

## API de oportunidades

Abra o [Swagger](https://radar-oportunidades.duckdns.org/api/docs) para testar consultas e ver os contratos da API. Em uma instalação local, use `/api/docs` no mesmo endereço do Radar. A especificação está em `/api/openapi.json`. O [tutorial de integração](https://radar-oportunidades.duckdns.org/#tutorial/api) explica como gerar um token e testar a primeira consulta.

Integre outro sistema usando a API de leitura `GET /api/v1/opportunities`. A API usa um token da conta, aplica as fontes do perfil e aceita os operadores de busca do Painel. A [documentação da API](docs/api.md) traz configuração, exemplos e o contrato das respostas.

## Importar e atualizar

Ao abrir ou trocar de aba, o Radar lê apenas a cópia salva. Se a fonte ainda não tiver uma cópia, a aba oferece a atualização manual. A rotina noturna consulta todos os portais. O navegador guarda os catálogos visitados para reutilizá-los ao trocar de aba ou reabrir a página com o mesmo acesso. Use **Atualizar fonte** na aba para consultar um portal novamente ou **Atualizar minhas fontes** para atualizar as fontes do perfil. A coleta em lote limita a concorrência e preserva a cópia de cada fonte que falhar. Pelo terminal, use `npm run sync` ou `docker compose exec app node server/sync.js`.

Cada fonte tem uma cópia e uma data de atualização próprias. Quando uma coleta falha, a aplicação mantém os dados já salvos daquela fonte e incorpora os resultados das fontes que responderam. A tradução reúne as republicações do mesmo edital sob um ID do Radar e mantém suas origens. O Painel e as abas usam os mesmos cartões, tabela e cronograma. A disponibilidade considera a etapa de ingresso, o calendário e a situação divulgada pela fonte. [Arquitetura da Oportunidade](docs/arquitetura-oportunidade.md)

As fontes de financiamento incluem FAPEMIG, Serrapilheira, Cemig, Lacuna Fund, Internet Society Foundation e IDRC, além de índices ministeriais de fomento e contratação de estudos. Escolha as que quer consultar no Painel e pela API em **Preferências**. Use **Seguir** na aba para receber novas oportunidades por e-mail. No celular, a aba revela os campos de busca e filtros ao tocar em **Buscar e filtrar**. [Portais e recortes](docs/fontes.md)

Ao selecionar **Petrobras** nas Preferências, o Radar consulta SIGITEC e Conexões para Inovação. A aba oferece um filtro por portal. Cada portal tem sua própria cópia no backup, preservada quando apenas o outro responde. A API v1 mantém a representação e os identificadores documentados.

Use **Exportar JSON** para baixar `radar-oportunidades.json` com as oportunidades já coletadas das fontes do perfil. A exportação contém apenas dados do catálogo. Para restaurar em desenvolvimento, salve o arquivo como `data/opportunities.json` ou no diretório definido em `DATA_DIR`. Para migrar um volume Docker anterior, combine o catálogo com a base de contas pelo roteiro de restauração. O backup da versão anterior é lido automaticamente e o arquivo em disco continua disponível até a primeira sincronização bem-sucedida.

Use `npm run sync -- --reprocess` para traduzir novamente os registros já publicados, preservando suas datas de coleta.

## Coletores com navegador

Finep, Conexões para Inovação e BID usam o navegador para ler o conteúdo renderizado. A imagem Docker inclui Chromium. Na execução direta, use Chrome, Edge ou Chromium instalado, ou configure o caminho do executável em `RADAR_CHROME`. A Finep percorre as páginas, o que pode levar alguns minutos.

## Adicionar uma fonte

Consulte o [mapa de portais e pontos de coleta](docs/fontes.md) para verificar a cobertura e as fontes oficiais.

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
