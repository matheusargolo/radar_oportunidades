# Instruções para manutenção com Codex

Leia o README para os comandos de execução. A documentação da automação fica neste arquivo para que novas sessões consigam trabalhar sem depender do histórico da conversa.

## Mapa do código

| Arquivo | Responsabilidade |
| --- | --- |
| `src/main.jsx` | Interface React em português, busca sem distinção de acentos, filtros, ordenação e paginação locais |
| `src/styles.css` | Estilos do painel, adaptação a telas menores e estados de interação |
| `server/opportunities.js` | Endereços oficiais, normalização dos registros, links por origem e regra de disponibilidade compartilhada com React |
| `server/store.js` | Download, arquivo JSON versionado, validação e troca atômica do backup |
| `server/index.js` | Rotas HTTP do catálogo, sincronização, exportação e entrega do build |
| `server/dev.js` e `vite.config.js` | Servidor de desenvolvimento e proxy para a API local |
| `test/opportunities.test.js` | Testes offline de normalização, prazo, cache e concorrência |

## Contratos a preservar

- A primeira abertura pode importar o catálogo quando o backup está ausente. Depois da primeira importação, leia a cópia local. Atualizações posteriores são explícitas, pelo botão **Atualizar dados** ou pela CLI `npm run sync`. Preserve o acesso ao backup diante de erro, resposta vazia ou mudança de formato.
- A rota pública de listagem devolve um array completo. O próprio portal pagina esse array no navegador. Se ele mudar de formato, confira a chamada original e a resposta antes de adaptar o importador.
- Os códigos `A`, `J`, `R`, `F` e `CC` são status do portal. A disponibilidade na interface cruza `A` com o prazo vigente. Preserve a avaliação de timestamps com fuso e de datas simples no horário de Brasília. O campo `nodeBackend` determina a rota pública do detalhe.
- Considere que já podem existir backups em `data/opportunities.json` com `version: 1`. Se mudar o formato, inclua leitura compatível ou migração. O backup mantém os registros originais em `records` e as linhas normalizadas em `items`.
- Mantenha a busca e os filtros sobre o catálogo inteiro. Pagine apenas depois de filtrar e ordenar. Preserve os rótulos da interface em português do Brasil.
- Mantenha `data/`, arquivos temporários da integração, dependências e builds fora do Git. Use registros sintéticos em testes.

## Verificação antes de entregar

1. Use Node.js 22.12 ou mais recente. Instale as versões do lockfile com `npm ci`.
2. Rode `npm test` e `npm run build`. No Windows, use `npm.cmd` se a política do PowerShell bloquear o script `npm.ps1`.
3. Se alterar o fluxo de importação, teste com um diretório de dados isolado via `DATA_DIR`. Confirme a primeira importação, depois confira se uma falha de atualização preserva a cópia anterior.
4. Se alterar a interface, teste busca, filtros, ordenação, paginação e a tabela em tela estreita. Se alterar os arquivos do Docker, rode `docker compose config` e compile a imagem quando o daemon estiver disponível.
