# BUG-010: seletor de perfil local (`/api/auth/profiles`, `/api/auth/select`) não existe

- **Responsável:** Dev Back (SPEC tarefa 3; contrato §1, §1.1 e §3.1)
- **Severidade:** alta (bloqueia o login sem senha no PC, a tela "Quem está ouvindo?" da tarefa 7 e o critério "rotas só locais")
- **Lote do defeito:** `main` @ d844874 (o mesmo em `feat/api` @ 9bc8c37)
- **Status:** corrigido e verificado em `main` @ 6281bc0, reconferido em fc9fee6 (2026-12-19)

## Passos
1. `node scripts/qa-env.mjs up --ref main --no-web` (API em `http://localhost:8081`).
2. Sem sessão: `GET /api/auth/profiles` e `POST /api/auth/select {"userId":"…"}`.
3. Sem sessão, com `Tailscale-User-Login: x@example.com`: `GET /api/auth/profiles`.
4. Logado por senha: `GET /api/auth/profiles`.

## Esperado (contrato)
- Passo 2: rota aberta **só localmente** → `200` com os perfis; `select` → `200 UserDto` e cookie de sessão.
- Passo 3: o guarda de §1.1 roda **antes** da autenticação → `403` "Disponível só no próprio computador".
- Passo 4: `200`.

## Obtido
- Passo 2: `401` sem corpo nas duas rotas.
- Passo 3: `401` (deveria ser `403`).
- Passo 4: `404` `{"detail":"No static resource api/auth/profiles.", …}`: a rota não existe.

O guarda em si funciona nas outras rotas: `GET /api/settings/system` sem sessão com `X-Forwarded-For` ou `Tailscale-User-Login` → `403`. Falta só incluir as duas rotas de perfil (e liberá-las sem sessão quando local).

## Evidência
- `tests/.work/v2-main-contract.log`: 23 falhas em `contract/01-local-only.spec.ts` e 11 em `contract/02-profiles.spec.ts`.
- Reproduzido à mão na API do QA (main d844874) em 2026-12-19, saídas acima.

## Como verificar a correção
`npx playwright test --project=contract contract/01-local-only.spec.ts contract/02-profiles.spec.ts` contra o commit da correção.

## Verificação (2026-12-19, `main` @ fc9fee6)
- Contrato `02-profiles`: profiles e select funcionam no PC; pelo Tailscale e com os cabeçalhos de proxy → 403. Sobra só a validação do corpo (userId que não é UUID ou é número → 404 em vez de 400), aberta à parte em BUG-015.
- e2e `01-shell` (desktop e celular): "Quem está ouvindo?" lista os 2 perfis, entra sem senha; com `Tailscale-User-Login` aparece só o formulário de senha.
