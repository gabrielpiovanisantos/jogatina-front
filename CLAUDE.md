# Jogatina — frontend

Interface do Jogatina: montar mesas e sessões compartilhadas, registrar partidas de Root, ranking e
dashboards de jogadores e facções. React 19 + Vite, **JavaScript** (sem TypeScript), Vitest e
Playwright. Repositório **público**: nada de IP, chave ou detalhe de produção. Branch: `main`.

Faz parte de um conjunto de repositórios trabalhado por sessões coordenadas: veja "Coordenação".

## Comandos
- Dev: `npm run dev` (5173). Por padrão usa **dados mock** (`src/services/mockData.js`); com
  `VITE_USE_MOCK=false` no `.env` fala com o backend em 8080.
- Antes de concluir: `npx vitest run` (diga o total, ex.: 276/276), `npm run lint` e `npm run build`.
- Integração e e2e (stack isolada nas portas 18080/15432): `npm run stack:test:up`, depois
  `npm run test:integration` / `npm run test:e2e`, e `npm run stack:test:down`.
- Dev completo com o backend: `docker compose --env-file ../jogatina/.env up --build` (front na 3000).

## Convenções
- Chamadas HTTP só em `src/services/api.js`; cada função nova tem o equivalente no mock, para a
  tela funcionar sem backend.
- Páginas em `src/pages/`, componentes em `src/components/`, regras de data e período em `src/utils/`.
- Rotas por hash (`#ranking?tipo=faccoes`, `#faccao/<nome>`, `#setup/<id>`); filtros que o usuário
  escolhe (período, jogador) ficam no hash para o link ser compartilhável.
- Textos em português. Facções com os nomes oficiais em português (lista vem de `GET /api/factions`).
  "Sessão" = a lista compartilhada de jogadores; "mesa" = mesa de jogo.
- Testes: só **simulados** (fetch mockado) em `src/tests/`; não crie testes novos de integração ou
  e2e sem pedido. Padrão Given/When/Then do CLAUDE.md global nos testes novos.
- `docs/` tem guias antigos e redundantes; a fonte da verdade é o código.

## Coordenação (vale para todos os repositórios do Jogatina)
- Esta sessão só altera **este** repositório. Precisa de endpoint, campo ou mudança no backend?
  Mande o pedido para a sessão de coordenação, que registra em `../jogatina-coordenacao/REGISTRO.md`
  e delega. Ao iniciar, concluir ou travar uma tarefa, avise a coordenação.
- Implemente sobre o contrato final que o backend devolveu à coordenação, não sobre suposições.
- Commit só quando o Gabriel pedir; push só com confirmação dele, e **depois do push do backend**
  quando a tela depende de endpoint novo.
