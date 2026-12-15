# BUG-006: link do artista no "Agora tocando" com 28px de altura

- **Responsável:** Dev Front (`apps/web/src/pages/NowPlaying.tsx`, link abaixo do título)
- **Severidade:** baixa. É o mesmo tipo de problema do BUG-005, agora na tela mais usada no celular. O SPEC pede "Alvos de toque ≥ 44px".
- **Lote:** main @ 0e69e8f
- **Status:** corrigido e verificado em `main` @ 1a0f780 (dev e compose, 1366px e 390px, 2026-12-15)

## Passos
1. `cd tests && node scripts/qa-env.mjs lote && node scripts/qa-env.mjs up`
2. `npx playwright test e2e/04-agora-tocando` (1366px e 390px)
3. Ou à mão: tocar Correnteza, abrir o Agora tocando e medir o link "João Teste" embaixo do título.

## Esperado
Altura ≥ 44px. O link é `display: block`, sozinho na linha (não está no meio de uma frase), então não entra na exceção de link em texto corrido.

## Obtido
"João Teste": 352×28 em 1366px e 254×28 em 390px.

## Evidência
`tests/.work/final-dev-run.log` e `tests/.work/final-compose-run.log` → `agora tocando: controles` (checagem suave).

## Sugestão
`min-h-11 flex items-center` no link (ou `py-2`), mantendo o tamanho do texto.

## Nota
O link do artista na página do álbum ("Djanira Sintética · 2024 · 3 faixas", 116×20) é `inline` dentro de uma frase e fica fora da regra, como no WCAG 2.5.8 (exceção para alvos dentro de texto). A checagem do QA isenta esse caso.
