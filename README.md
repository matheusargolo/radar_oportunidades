# Radar de Oportunidades

Catálogo em React com chamadas públicas, projetos e dados abertos. A Petrobras tem uma tabela com ordenação e paginação. As demais fontes apresentam os campos que o portal publica, com busca e filtros quando aplicáveis. Cada fonte integrada tem uma aba com visualização própria. A lista de fontes fica na barra de navegação e no seletor ao lado.

## Rodar com Docker

```sh
docker compose up --build -d
```

Abra http://localhost:3000. Os dados ficam no volume `radar_oportunidades_data`. Para usar outro volume, defina `RADAR_DATA_VOLUME` no ambiente ou no arquivo local `.env`. Em instalações anteriores à troca de nome, pare o contêiner antigo antes de subir o novo e preserve o volume `aplicacao_oportunidades_petrobras_opportunities` ou copie seu backup para o volume novo.

## Rodar sem Docker

Use Node.js 22.12 ou mais recente.

```sh
npm ci
npm run build
npm start
```

Abra http://localhost:3000. Para desenvolvimento com recarregamento automático, use `npm run dev` e abra http://localhost:5173. A API de desenvolvimento usa a porta 3000.

## Importar e atualizar

Ao abrir uma aba sem backup, o Radar consulta aquela fonte. Depois, ele reutiliza o catálogo salvo. Use **Atualizar fonte** na aba para consultar um portal novamente ou **Atualizar todas** para carregar as fontes cadastradas. A coleta em lote limita a concorrência e preserva a cópia de cada fonte que falhar. Pelo terminal, use `npm run sync` ou `docker compose exec app node server/sync.js`.

Cada fonte tem uma cópia e uma data de atualização próprias. Quando uma coleta falha, a aplicação mantém os dados já salvos daquela fonte e incorpora os resultados das fontes que responderam. A disponibilidade combina a indicação de abertura de cada fonte com o prazo informado. O painel usa o horário de Brasília para datas sem hora.

Use **Baixar backup** para exportar o catálogo em JSON. O arquivo local padrão é `data/opportunities.json` e pode ser restaurado nesse caminho ou no diretório definido em `DATA_DIR`. O backup da versão anterior é lido automaticamente e o arquivo em disco continua disponível até a primeira sincronização bem-sucedida.

## Coletores com navegador

Finep, Conexões para Inovação e BID usam o navegador para ler o conteúdo renderizado. A imagem Docker inclui Chromium. Na execução direta, use Chrome, Edge ou Chromium instalado, ou configure o caminho do executável em `RADAR_CHROME`. A Finep percorre as páginas, o que pode levar alguns minutos.

## Adicionar uma fonte

As próximas integrações e os links dos portais estão na [mapa de portais e pontos de coleta](docs/fontes.md).

1. Crie um módulo em `server/sources/` com o contrato descrito no [AGENTS.md](AGENTS.md).
2. Registre o coletor em `server/sources/index.js` e a visualização correspondente em `src/sources/index.jsx`.
3. Cubra o normalizador e a paginação da fonte com testes offline e execute `npm test` e `npm run build`.
4. Inicie a aplicação e clique em **Atualizar dados**. O catálogo, o filtro de fonte e a exportação já usam o registro de fontes.

## Testes

```sh
npm test
npm run build
```
