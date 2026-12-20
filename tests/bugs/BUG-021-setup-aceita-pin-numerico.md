# BUG-021: `POST /api/setup` aceita `pin` como número JSON (`1234`), e `PUT …/pin` recusa o mesmo valor

- **Responsável:** Dev Back (`apps/api`, validação do corpo do setup)
- **Severidade:** baixa. A tela sempre manda o PIN como texto, então ninguém que usa o app chega nisso. O problema é a diferença de regra entre as rotas: o §3.1 e o §3.8 mostram o `pin` sempre como texto de 4 dígitos (`"1234"`) ou `null`. O `PUT /api/settings/profiles/{id}/pin` recusa um número com 400 `errors.pin`, mas o setup converte o número em texto e conclui a configuração.
- **Lote do defeito:** `main` @ caba493
- **Status:** ✅ corrigido (Dev Back, feat/api ad8baf7, na `main` desde e104cb4) e **verificado pelo QA em `main @ 86ddb2a`** (20/12/2026): setup com `pin: 1234` → 400 com `errors["profiles[0].pin"]` e nada é criado. O `test.fail` saiu; o caso "PIN número (BUG-021)" de `contract/90-setup` passou a ser regressão comum (`tests/.work/t16-contract.txt`, 477 de 477).

## Passos
1. Com o dev-env, em `tests`: `node scripts/qa-env.mjs up --ref main`. Depois `npx playwright test --project=contract contract/90-setup.spec.ts`, que sobe uma API do zero na porta 8082, sem perfis.
2. Ou à mão, numa API sem setup: `POST /api/setup` com `{"roots":[{"path":"<pasta válida>","label":null}],"profiles":[{"username":"francisco.qa","displayName":"Francisco QA","pin":1234}]}` (o `pin` sem aspas).
3. Para comparar, numa API com perfis e sessão local: `PUT /api/settings/profiles/{id}/pin` com `{"pin":1234}`.

## Esperado
Setup → `400` com `errors["profiles[0].pin"]`, e nada é criado. É o mesmo tratamento do `PUT …/pin` e do `POST /api/auth/select`, que não aceitam número.

## Obtido
Setup → `202` com `{user, scan}`: a configuração é concluída e o perfil fica com o PIN `"1234"`. O `PUT …/pin` com `{"pin":1234}` → `400 errors.pin`, como esperado (`contract/02-profiles`, "PIN inválido (número em vez de texto)", passou).

## Evidência
Os logs dessas duas execuções foram sobrescritos pelas rodadas seguintes. O que ficou anotado:
- Rodada completa em caba493, com o corpo válido + `pin: 1234`: `Expected: 400`, `Received: 202`, corpo `{"user":{"id":"01a29581-…","username":"francisco.qa","displayName":"Francisco QA","localAccess":true},"scan":{"state":"running",…}}`.
- Mesmo caso sem pastas: `chave do erro ({"roots":"informe ao menos uma pasta"})`, ou seja, o `pin: 1234` não gera erro.
- Hoje o caso roda como falha esperada (`test.fail`) em `contract/90-setup.spec.ts`. Para ver o erro de novo, tire a linha `test.fail(…BUG-021…)` e rode o arquivo.

## Sugestão
No DTO do setup, aceitar só texto no `pin`. Pode ser pelo mesmo caminho do `PUT …/pin`, ou com `@JsonFormat(shape = STRING)` / desligando `ALLOW_COERCION_OF_SCALARS` nesse campo, além do `@Pattern("^\\d{4}$")`.
