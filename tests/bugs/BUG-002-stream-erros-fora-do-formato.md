# BUG-002: stream devolve 404 sem corpo e 416 com o arquivo de áudio inteiro

- **Responsável:** Dev Back (`apps/api`, `streaming/StreamController`)
- **Severidade:** média no 416 (manda o arquivo inteiro numa resposta de erro: desperdício de banda no celular e o player pode tentar tocar o corpo), baixa no 404 (formato de erro)
- **Lote:** main @ 622633d (tarefas 4, 5 e 6)
- **Status:** corrigido e verificado em `main` @ e171d90 (contrato 96/96, 2026-12-15)

## Passos
1. `cd tests && node scripts/qa-env.mjs up` e fazer login como `qa_ana` (senha em `tests/.env.qa`), guardando o cookie:
   `curl -s -c jar -H "Content-Type: application/json" -d "{\"username\":\"qa_ana\",\"password\":\"<senha>\"}" http://localhost:8081/api/auth/login`
2. Faixa que não existe: `curl -s -i -b jar http://localhost:8081/api/stream/999999`
3. Range fora do arquivo: `curl -s -i -b jar -H "Range: bytes=99999999-" http://localhost:8081/api/stream/1`

## Esperado (contrato §1 e §3.4)
- 404 com corpo ProblemDetail: `{"type":"about:blank","title":"Not Found","status":404,"detail":"Faixa 999999 não existe","instance":"/api/stream/999999"}` e `Content-Type: application/problem+json`.
- 416 com `Content-Range: bytes */<tamanho>` e **sem** o áudio no corpo (corpo vazio ou ProblemDetail).

## Obtido
```
HTTP/1.1 404
Content-Length: 0            ← sem corpo, sem Content-Type

HTTP/1.1 416
Content-Range: bytes */81288 ← certo
Content-Type: audio/mpeg     ← errado
Content-Length: 81288        ← o arquivo inteiro vai junto
ID3....TIT2 Pausa ...
```

## Evidência
- Testes: `tests/contract/40-stream.spec.ts` → "Range fora do arquivo → 416", "faixa inexistente → 404", "arquivo sumido do disco → 404".
- Comando: `cd tests && npx playwright test --project=contract contract/40-stream.spec.ts`

## Sugestão
O 404 provavelmente sai de um `ResponseEntity.notFound()` sem corpo: lançar `ResponseStatusException(NOT_FOUND, "Faixa X não existe")` (passa pelo `ApiExceptionHandler`). No 416, devolver `ResponseEntity.status(416).header(CONTENT_RANGE, "bytes */" + size).build()` sem o `Resource`.
