# BUG-015: validação de corpo aceita tipos errados (select, import, porta)

- **Responsável:** Dev Back (contrato §1 "400 corpo inválido", §3.1, §3.7)
- **Severidade:** baixa (só no PC, sem efeito de segurança). O pior é o da importação: um `version` errado **consome** a importação única, e a certa depois dá 409.
- **Lote do defeito:** `main` @ 6281bc0, igual em fc9fee6
- **Status:** corrigido e verificado em `main` @ ac8b491 (2026-12-19)

## Passos
API do QA (`node scripts/qa-env.mjs up --ref main --no-web`, porta 8081), sessão local do perfil `qa_ana`:
1. `POST /api/auth/select` com `{"userId":"qa_ana"}` e com `{"userId":1}`.
2. App novo de dados (`qa-env down` e `up`): `POST /api/settings/import/mvp` com o corpo de `tests/fixtures/mvp-export.json` trocando `"version": 1` por `"version": "1"`.
3. `PATCH /api/settings/system` com `{"port":"abc"}` e com `{"port":8090.5}`.

## Esperado (contrato)
1. `400` (userId tem que ser UUID).
2. `400` antes de importar qualquer coisa (versão ≠ 1, número).
3. `400` com `errors.port` nos dois; nada muda.

## Obtido
1. `404 {"detail":"Perfil não existe"}` nos dois.
2. `200 {"imported":{"favorites":3,"playlists":3,"playlistItems":57,"plays":3},"skippedUsers":["qa_fantasma"]}`: o texto vira número (coerção do Jackson) e a importação acontece.
3. `"abc"` → `400`, mas sem `errors.port`. `8090.5` → `200` e `restartRequired: true` (a porta foi aceita, arredondada).

## Evidência
- `tests/.work/v2-fc9-contract.txt` (rodada completa de contrato em fc9fee6).
- Testes: `contract/02-profiles.spec.ts:73`, `contract/65-import-mvp.spec.ts:29` (`version "1" (texto)`), `contract/85-settings-system.spec.ts:33`.

## Sugestão
Desligar a coerção de escalares no Jackson (`MapperFeature.ALLOW_COERCION_OF_SCALARS` false, ou `@JsonFormat(shape = NUMBER_INT)` nos campos), tipar `userId` como `UUID` e devolver `errors.<campo>` também quando o erro é de leitura do JSON.

## Verificação final (2026-12-19, `main` @ ac8b491)
select com userId não-UUID ou número → 400; import com `version: "1"` → 400 sem importar; porta `"abc"` e `8090.5` → 400 com `errors.port`. Testes `02-profiles`, `65-import-mvp`, `85-settings-system` passam.
