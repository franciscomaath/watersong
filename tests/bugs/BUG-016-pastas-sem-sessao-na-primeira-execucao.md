# BUG-016: `GET /api/settings/roots` responde sem sessão durante a primeira execução

- **Responsável:** Dev Back (contrato §1 "rotas abertas", §3.8; tarefa 4)
- **Severidade:** baixa/média. Só no PC (pelo Tailscale continua 403), e no app novo a lista vem vazia, mas abre uma rota de Configurações além das três que o contrato libera.
- **Lote do defeito:** `main` @ 6281bc0, igual em fc9fee6
- **Status:** corrigido e verificado em `main` @ ac8b491 (2026-12-19)

## Passos
1. App novo, sem perfis: `node scripts/qa-env.mjs` com a pasta de dados vazia (o `contract/90-setup.spec.ts` faz isso).
2. Sem sessão, do próprio PC: `GET /api/auth/profiles`, `GET /api/tracks`, `GET /api/settings/roots`.

## Esperado (contrato)
Na primeira execução só ficam abertas `GET /api/setup/state`, `POST /api/setup` e `POST /api/settings/roots/pick`. O resto exige sessão: `GET /api/settings/roots` → `401`.

## Obtido
- `GET /api/auth/profiles` → `200 []` ✅
- `GET /api/tracks` → `401` ✅
- `GET /api/settings/roots` → **`200`** ❌

## Evidência
- `tests/.work/v2-fc9-contract.txt`, teste `contract/90-setup.spec.ts:36` ("app novo: sem perfis no seletor; rotas comuns continuam exigindo sessão"), linha 41.

## Observação
Se o assistente precisar listar pastas antes de criar os perfis, o certo é o contrato liberar isso de forma explícita; hoje o assistente manda as pastas no `POST /api/setup`.

## Verificação final (2026-12-19, `main` @ ac8b491)
App novo, sem sessão: `GET /api/settings/roots` → 401; só `setup/state`, `setup` e `roots/pick` ficam abertas. `contract/90-setup.spec.ts:36` passa.
