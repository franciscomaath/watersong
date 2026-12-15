# BUG-001: erros gerados pelo Spring vêm sem `type` e `instance` (formato de erro do contrato §1)

- **Responsável:** Dev Back (`apps/api`, `common/ApiExceptionHandler`)
- **Severidade:** baixa (o front lê `status`/`detail`/`errors`, que estão certos), mas é desvio do contrato e inconsistente entre rotas
- **Lote:** main @ 71bd3f6 (tarefa 3)
- **Status:** corrigido e verificado em `main` @ e171d90 (contrato 96/96, 2026-12-15)

## Passos
1. Subir a API (ambiente do QA: `cd tests && node scripts/qa-env.mjs up --no-web`).
2. `curl -s -X POST http://localhost:8081/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"qa_ana\",\"password\":\"errada\"}"`
3. `curl -s -X POST http://localhost:8081/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"\",\"password\":\"x\"}"`
4. Comparar com `curl -s http://localhost:8081/api/stream/1` (401 do entry point).

## Esperado (contrato §1)
```json
{ "type": "about:blank", "title": "Unauthorized", "status": 401, "detail": "Usuário ou senha inválidos", "instance": "/api/auth/login" }
```

## Obtido
```
401 login errado : {"detail":"Usuário ou senha inválidos","status":401,"title":"Unauthorized"}
400 campo vazio  : {"detail":"Dados inválidos","status":400,"title":"Bad Request","errors":{"username":"não pode ser vazio"}}
400 JSON quebrado: {"detail":"Failed to read request","status":400,"title":"Bad Request"}
401 sem sessão   : {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Faça login para continuar","instance":"/api/stream/1"}   ← este está certo
```
Os erros do `SecurityConfig` (JSON montado à mão) trazem `type` e `instance`; os do Spring MVC (`ResponseStatusException`, validação, corpo ilegível) não.
Extra: o `detail` do JSON quebrado está em inglês ("Failed to read request").

## Evidência
- Teste: `tests/contract/00-auth.spec.ts` (7 falhas, todas por esse motivo; o resto do lote passou).
- Comando: `npx playwright test --project=contract` → 26 passed, 7 failed.

## Sugestão
No `ApiExceptionHandler`, sobrescrever `handleExceptionInternal` (ou `createResponseEntity`) e, quando o corpo for `ProblemDetail`, preencher `instance` com o caminho da requisição e garantir `type` (`about:blank`) no JSON. Alternativa: o Tech Lead relaxa o contrato ("`type` ausente = `about:blank`", como diz a RFC 9457), mas `instance` continua faltando.
