# Watersong

Web player de músicas da biblioteca local. Escopo e tarefas: ver `SPEC.md`.

## Stack
- `apps/api`: Spring Boot 4 + Java 21, monólito modular, PostgreSQL (Flyway, `pg_trgm`, `unaccent`)
- `apps/web`: React + Vite + TypeScript + Tailwind v4, Zustand (player), TanStack Query (API), vite-plugin-pwa
- `docker-compose.yml` na raiz: db + api + web

## Comandos
- Banco: `docker compose up -d db`
- API: `cd apps/api && ./mvnw spring-boot:run` · testes: `./mvnw test`
- Web: `cd apps/web && npm install && npm run dev` · build: `npm run build` · lint: `npm run lint`
- Tudo: `docker compose up --build`

## Convenções
- Back-end: um pacote por módulo (`library`, `catalog`, `streaming`, `playback`, `playlists`, `users`). Um módulo não acessa o repositório de outro; usa o serviço dele.
- Caminhos de arquivo sempre relativos à pasta raiz configurada (`WATERSONG_LIBRARY_ROOT`). Nunca gravar caminho absoluto no banco.
- Autenticação por sessão com cookie httpOnly (o `<audio src>` não envia header). Não usar JWT no header.
- Áudio pelo elemento `<audio>` nativo. Não usar Web Audio API no MVP (problemas em segundo plano no iOS).
- Front: TypeScript strict; estado do player só no store Zustand; dados do servidor só via TanStack Query.
- UI: alvos de toque ≥ 44px, contraste ≥ 4.5:1, `aria-label` em botões só com ícone.
- Mudança de schema sempre por migração Flyway nova (nunca editar uma migração já aplicada).
- Commits: Conventional Commits (`feat:`, `fix:`, `chore:`…), um por tarefa do SPEC.
- Contrato da API: `docs/api-contract.md`. Mudança de contrato passa pelo Tech Lead antes.

## Branches e pastas (um agente por worktree)
| Branch | Pasta | Dono | Escopo |
|---|---|---|---|
| `main` | `workspace/watersong` | Tech Lead | `SPEC.md`, `CLAUDE.md`, `README.md`, `docs/`, compose final, merges |
| `feat/api` | `workspace/watersong-api` | Dev Back | `apps/api`, migrações, serviço `db` do compose |
| `feat/web` | `workspace/watersong-web` | Dev Front | `apps/web` |
| `test/qa` | `workspace/watersong-qa` | QA | `tests/` (fixtures, plano, e2e) |

- Ninguém edita fora do seu escopo nem faz `git checkout` de outra branch na sua pasta.
- Para pegar o que já entrou: `git merge main` na sua branch.
- O Tech Lead faz merge em `main` em lotes pequenos, só com build e testes verdes.
