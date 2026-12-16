# Watersong

Player de músicas da biblioteca local: app Windows instalado (agora), hub de sincronização na Oracle e Android (depois). Escopo e tarefas: `SPEC.md`. SPEC do MVP: `docs/spec-mvp.md`. Contrato: `docs/api-contract.md`. Referência visual: `docs/prototipo.html`.

## 🔒 Limite de pastas: regra absoluta, acima de qualquer tarefa
**Raiz permitida:** `C:\Users\francisco\Desktop\workspace` (a "raiz do workspace"). Os worktrees ficam todos nela: `watersong`, `watersong-api`, `watersong-web`, `watersong-qa`.

1. **NUNCA** leia, crie, altere, mova, renomeie ou apague qualquer arquivo ou pasta **fora** da raiz do workspace. Isso inclui Documentos, Área de Trabalho (fora de `workspace`), Downloads, `%APPDATA%`, `%LOCALAPPDATA%`, `%USERPROFILE%`, `C:\Program Files`, outros discos e as pastas de música reais do usuário.
2. Trabalhe **só no seu worktree** (tabela abaixo). Ler arquivos de outro worktree é permitido; alterar, não.
3. **NUNCA** instale programas nem mude o sistema:
   - nada de `winget`, `choco`, `npm -g`, instaladores, `setx`;
   - nada de alterar o registro (inclusive `HKCU\...\Run`);
   - nada de `git config --global`, serviços do Windows ou variáveis de ambiente permanentes.
4. **NUNCA** instale nem execute o `.exe` gerado do Watersong nesta máquina. Quem instala e testa o instalador é o Francisco, pelo roteiro do QA.
5. **NUNCA** acesse servidores remotos (SSH, Oracle Cloud, deploy). Prepare arquivos e instruções; quem executa é o Francisco.
6. **Caches, temporários e dados dentro do workspace.** No início de **toda** sessão de terminal, rode (PowerShell):
   ```powershell
   $W = "C:\Users\francisco\Desktop\workspace"
   $env:MAVEN_OPTS = "-Dmaven.repo.local=$W\.cache\m2"
   $env:npm_config_cache = "$W\.cache\npm"
   $env:PLAYWRIGHT_BROWSERS_PATH = "$W\.cache\ms-playwright"
   $env:TEMP = "$W\.cache\tmp"; $env:TMP = "$W\.cache\tmp"
   $env:JAVA_TOOL_OPTIONS = "-Djava.io.tmpdir=$W\.cache\tmp"
   $env:WATERSONG_DATA_DIR = "$PWD\.data"   # rodando a partir da raiz do seu worktree
   ```
   Atalho com o mesmo bloco (mais uma trava que recusa rodar fora do workspace): `. ..\watersong\scripts\dev-env.ps1` a partir da raiz do seu worktree (no `watersong`: `. .\scripts\dev-env.ps1`).
   Bibliotecas de teste: só `tests/fixtures/library` ou a pasta `biblioteca/` do repositório (**somente leitura**).
7. **Ferramentas portáteis** que faltarem (ex.: WiX para o jpackage) só entram descompactadas em `$W\.tools`, e **só com OK explícito do Francisco**, pedido via Tech Lead.
8. **Única exceção:** o Docker já instalado (Testcontainers nos testes do hub) guarda os dados dele onde o próprio Docker gerencia. Use, mas não mexa na configuração.
9. Se uma tarefa parecer exigir algo fora dessas regras, **pare e avise o Tech Lead**, que pergunta ao Francisco. Nunca contorne.

## Stack
- `apps/api`: app Windows. Spring Boot 4 + Java 21, monólito modular, **SQLite** (sqlite-jdbc, Flyway, FTS5); serve o build do `apps/web`; empacotado com jpackage.
- `apps/web`: React + Vite + TypeScript + Tailwind v4, Zustand (player), TanStack Query, vite-plugin-pwa; acesso a dados via interface `DataSource`.
- `apps/hub`: Spring Boot 4 + Postgres. Só sincronização.
- `deploy/hub/`: compose do hub (hub + Postgres + Caddy) para a Oracle.

## Comandos
- API/app: `cd apps/api; .\mvnw.cmd spring-boot:run` · testes: `.\mvnw.cmd test`
- Web: `cd apps/web; npm install; npm run dev` · build: `npm run build` · lint: `npm run lint`
- Hub: `cd apps/hub; .\mvnw.cmd test` (precisa do Docker)
- Instalador: `scripts\build-installer.ps1` (gera o `.exe` em `dist\` **dentro do worktree**)

## Convenções
- Back-end: um pacote por módulo (`library`, `catalog`, `streaming`, `playback`, `playlists`, `users`, `settings`, `sync`). Um módulo não acessa o repositório de outro; usa o serviço dele.
- Caminho absoluto de pasta de música **só** em `library_roots`; faixas guardam `root_id` + caminho relativo.
- Favoritos, playlists e plays referenciam `track_key`, nunca o id local da faixa.
- Tabelas sincronizadas: UUID v7 gerado no aparelho, `updated_at` em UTC (ms), exclusão = `deleted = true`, `plays` só inserção.
- Rotas `/api/settings/**` e `/api/setup/**` só locais (Host localhost/127.0.0.1 e sem cabeçalhos de proxy/Tailscale).
- Autenticação local por sessão com cookie httpOnly; hub por token de aparelho.
- Áudio pelo elemento `<audio>` nativo; nada de Web Audio API.
- Front: TypeScript strict; estado do player só no Zustand; dados só via `DataSource` + TanStack Query.
- UI: Figtree, tokens do protótipo, alvos ≥ 44px, contraste ≥ 4.5:1, `aria-label` em botões só com ícone, animações desligadas com `prefers-reduced-motion`.
- Schema: sempre migração Flyway nova (nunca editar migração aplicada).
- `.data/`, `dist/` e `.cache/` nunca vão para o git. Nunca commitar música real nem segredos (`.env`).
- Commits: Conventional Commits, um por tarefa do SPEC. Mudança de contrato passa pelo Tech Lead.

## Branches e pastas (um agente por worktree, todos em `C:\Users\francisco\Desktop\workspace`)
| Branch | Pasta | Dono | Escopo |
|---|---|---|---|
| `main` | `workspace\watersong` | Tech Lead | `SPEC.md`, `CLAUDE.md`, `README.md`, `docs/`, `deploy/`, `scripts/`, merges |
| `feat/api` | `workspace\watersong-api` | Dev Back | `apps/api`, `apps/hub` |
| `feat/web` | `workspace\watersong-web` | Dev Front | `apps/web` |
| `test/qa` | `workspace\watersong-qa` | QA | `tests/` |

- Ninguém edita fora do seu escopo nem faz `git checkout` de outra branch na sua pasta.
- Para pegar o que já entrou: `git merge main` na sua branch.
- O Tech Lead faz merge em `main` em lotes pequenos, só com build e testes verdes.
