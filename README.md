# Radar de Oportunidades

Catálogo de chamadas públicas em React, com busca por código, título, objetivo ou nome da fonte. A tabela tem filtros de disponibilidade, status e fonte, ordenação, paginação e links para os editais. A primeira integração é o SIGITEC Petrobras.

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

Na primeira abertura sem backup, a aplicação consulta as fontes cadastradas. Depois disso, é possível usar o catálogo salvo sem consultar os portais. Use **Atualizar dados** para sincronizar, inclusive depois de cadastrar uma fonte nova. Pelo terminal, use `npm run sync` ou `docker compose exec app node server/sync.js`.

Cada fonte tem uma cópia e uma data de atualização próprias. Quando uma coleta falha, a aplicação mantém os dados já salvos daquela fonte e incorpora os resultados das fontes que responderam. A disponibilidade combina a indicação de abertura de cada fonte com o prazo informado. O painel usa o horário de Brasília para datas sem hora.

Use **Baixar backup** para exportar o catálogo em JSON. O arquivo local padrão é `data/opportunities.json` e pode ser restaurado nesse caminho ou no diretório definido em `DATA_DIR`. O backup da versão anterior é lido automaticamente e o arquivo em disco continua disponível até a primeira sincronização bem-sucedida.

## Adicionar uma fonte

As próximas integrações e os links dos portais estão na [mapa de portais e pontos de coleta](docs/fontes.md).

1. Crie um módulo em `server/sources/` com o contrato descrito no [AGENTS.md](AGENTS.md).
2. Registre o coletor em `server/sources/index.js`.
3. Cubra o normalizador e a paginação da fonte com testes offline e execute `npm test` e `npm run build`.
4. Inicie a aplicação e clique em **Atualizar dados**. O catálogo, o filtro de fonte e a exportação já usam o registro de fontes.

## Testes

```sh
npm test
npm run build
```
