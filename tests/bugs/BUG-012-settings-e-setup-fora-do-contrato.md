# BUG-012: respostas de Configurações e primeira execução fora do contrato

- **Responsável:** Dev Back (contrato §1 e §3.7/§3.8; tarefa 4)
- **Severidade:** média (o front segue o contrato: datas e campos errados quebram a tela de Pastas e o assistente)
- **Lote do defeito:** `main` @ d844874
- **Status:** corrigido e verificado em `main` @ ac8b491 (2026-12-19)

## Passos
API do QA (`qa-env up --ref main --no-web`), logado:
1. `GET /api/settings/roots`
2. `POST /api/settings/roots/{id}/scan`
3. `GET /api/setup/state`
4. `GET /api/settings/system`

## Esperado (contrato) e obtido

| # | Esperado | Obtido |
|---|---|---|
| 1 | `lastScanAt` em ISO-8601 UTC (`"2026-12-16T18:00:00Z"`); o front tipa como `string` | número em ms: `"lastScanAt":1797707342424` (também aparece `"scanning":false`, que não está no RootDto) |
| 2 | `202` → **ScanStatusDto** (`state`, `rootId`, `filesSeen`…) | `202` → **RootDto**: `{"id":1,…,"trackCount":13,"scanning":true}` |
| 3 | `{ "completed", "hasRoots", "hasProfiles" }` | `{"completed":true,"hasRoots":true}`, sem `hasProfiles` |
| 4 | ~~sem `installed`~~ | **Resolvido no contrato** (main 8cbe2bc: `installed` entrou). O teste `85` agora exige `installed:false` em teste. |

## Evidência
- `tests/.work/v2-main-contract.log`: falhas em `15-roots-offline` (scan da pasta), `90-setup` (hasProfiles) e `85-settings-system` (campo a mais).
- Item 1 achado nesta rodada; o teste `15-roots-offline` › "GET /api/settings/roots" agora confere o formato da data.
- Reproduzido à mão na API do QA (main d844874) em 2026-12-19.

## Como verificar a correção
`npx playwright test --project=contract contract/15-roots-offline.spec.ts contract/85-settings-system.spec.ts contract/90-setup.spec.ts`.

## Verificação (2026-12-19, `main` @ fc9fee6)
| Item | Situação |
|---|---|
| 1. `lastScanAt` como número (epoch) | ❌ aberto: `GET /api/settings/roots` → `"lastScanAt": 1797707680469`; contrato §1 pede ISO-8601 UTC (`"2026-12-19T19:19:11.755Z"`). Teste: `contract/15-roots-offline.spec.ts:30`. |
| 2. `POST roots/{id}/scan` sem `ScanStatusDto` | ✅ corrigido |
| 3. `hasProfiles` no `setup/state` | ✅ corrigido |
| 4. `installed` no `settings/system` | ✅ resolvido no contrato (campo `installed`) |

Observação para o contrato: em `GET /api/settings/system`, `port` é a porta **em uso** (depois de `PATCH {port: 8091}` vem `port: 8081, restartRequired: true`). O front e72eea4 já conta com isso; vale escrever no §3.7.

## Verificação final (2026-12-19, `main` @ ac8b491)
`lastScanAt` agora em ISO-8601 UTC (`contract/15-roots-offline.spec.ts:30` passa); itens 2 a 4 seguem ok. A semântica de `port` (porta em uso) entrou no contrato em f747de7.
