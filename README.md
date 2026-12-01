# Radar de oportunidades Petrobras

Aplicação React para consultar o catálogo público do SIGITEC Petrobras. A tabela tem busca por código, título ou palavras do objetivo, filtros de disponibilidade e status oficial, ordenação por prazo, código ou título, paginação e links para as chamadas originais.

## Rodar com Docker

```sh
docker compose up --build
```

Abra http://localhost:3000. A cópia local fica no volume Docker `opportunities` e persiste ao recriar o contêiner. Use **Baixar backup** na interface para salvar o JSON no computador.

## Rodar sem Docker

Use Node.js 22.12 ou mais recente.

```sh
npm ci
npm run build
npm start
```

Abra http://localhost:3000. Para desenvolvimento com recarregamento automático, use `npm run dev` e abra http://localhost:5173. O servidor de desenvolvimento usa a porta 3000 para a API.

## Importar e atualizar

Na primeira abertura sem cópia local, a aplicação importa o catálogo completo publicado pelo SIGITEC, incluindo chamadas encerradas. Nas próximas aberturas, ela lê a cópia local. Para baixar dados novos, clique em **Atualizar dados** ou execute `npm run sync`. Com Docker, a atualização por terminal pode ser disparada com `docker compose exec app node server/sync.js`.

O catálogo padrão é `data/opportunities.json`. Ele inclui data da sincronização, registros originais e campos preparados para busca. É possível alterar o diretório com a variável `DATA_DIR`. Para restaurar uma cópia baixada pela interface, salve o arquivo como `opportunities.json` dentro do diretório de dados.

A disponibilidade combina o status oficial de abertura com a data ou horário publicado, usando o horário de Brasília para datas sem fuso. Se a importação falhar, a última cópia permanece disponível. O acesso ao portal é necessário durante a importação.

## Testes

```sh
npm test
npm run build
```
