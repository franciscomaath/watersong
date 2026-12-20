# BUG-017: o app instalado serve `manifest.webmanifest` como `application/octet-stream` (volta do BUG-004)

- **Responsável:** Dev Back (o jar agora serve a tela; `apps/api`)
- **Severidade:** baixa. A tela abre e o e2e passa, mas o tipo certo é `application/manifest+json`. É o arquivo que o iPhone lê para instalar o PWA (critério 5 e roteiro manual G). No MVP o nginx já tinha sido corrigido (BUG-004); na v2 quem serve é o Spring, sem esse tipo, e com `X-Content-Type-Options: nosniff`.
- **Lote do defeito:** `main` @ 07b355e (jar gerado como o instalador: `-Pweb`)
- **Status:** aberto

## Passos
1. Na raiz do worktree, com o dev-env: `cd tests; node scripts/qa-env.mjs up --packaged --ref main`. Esse comando faz o build do web e do jar com `-Pweb`, igual ao `scripts/build-installer.ps1`, e sobe o jar em 8081.
2. `curl -sI http://localhost:8081/manifest.webmanifest`
3. Ou então: `$env:WS_WEB_URL='http://localhost:8081'; npx playwright test --project=e2e-desktop --project=e2e-mobile`

## Esperado
`200` com `Content-Type: application/manifest+json`, como no MVP depois do BUG-004 (`e2e/01-shell.spec.ts:123`).

## Obtido
`200` com `Content-Type: application/octet-stream` (e `X-Content-Type-Options: nosniff`). O resto da tela embutida está certo: `/`, `/assets/*`, rotas da tela recarregadas (`/library`, `/favorites`, `/settings`), `/sw.js` e `/api/*`.

## Evidência
- `tests/.work/v2-jar-check-front.txt`: linha `ERRO GET /manifest.webmanifest: 200 application/octet-stream`.
- `tests/.work/v2-jar-e2e.txt`: e2e contra a tela do jar, 30 passaram e 2 falharam. São os dois `PWA: manifest com o tipo certo (BUG-004)`, em 1366px e 390px: `Expected pattern: /^application\/manifest\+json/`, `Received string: "application/octet-stream"`.

## Sugestão
Registrar o tipo da extensão `webmanifest` no servidor embutido. Por exemplo, um `WebServerFactoryCustomizer<ConfigurableServletWebServerFactory>` que faça `MimeMappings.add("webmanifest", "application/manifest+json")`, ou a propriedade equivalente da versão do Spring Boot em uso.
