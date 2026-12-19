# BUG-011: `POST /api/settings/import/mvp` não existe

- **Responsável:** Dev Back (SPEC tarefa 3 e "Decisões tomadas": importar os dados do MVP; contrato §3.7)
- **Severidade:** alta (sem ela o Francisco perde favoritos, playlists e histórico do MVP ao trocar de app)
- **Lote do defeito:** `main` @ d844874 (o mesmo em `feat/api` @ 9bc8c37)
- **Status:** aberto (2026-12-19)

## Passos
1. `node scripts/qa-env.mjs up --ref main --no-web`.
2. Logado (sessão local), `POST /api/settings/import/mvp` com o corpo de `tests/fixtures/mvp-export.json` (formato do `scripts/export-mvp.sql`).

## Esperado (contrato)
`200` `{ "imported": { "favorites", "playlists", "playlistItems", "plays" }, "skippedUsers": [] }` com as contagens de `tests/fixtures/mvp-export.expected.json`; segunda importação → `409`; formato/versão errados → `400`.

## Obtido
`404` `{"detail":"No static resource api/settings/import/mvp.", …}`.

## Evidência
- `tests/.work/v2-main-contract.log`: `contract/65-import-mvp.spec.ts` falha no 1º teste e os demais (seriais) não rodam.
- Reproduzido à mão na API do QA (main d844874) em 2026-12-19.

## Como verificar a correção
`npx playwright test --project=contract contract/65-import-mvp.spec.ts`.
