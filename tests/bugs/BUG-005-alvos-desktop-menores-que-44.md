# BUG-005: controles do layout desktop com alvo de toque menor que 44px

- **Responsável:** Dev Front (`apps/web/src/components/Layout.tsx`, `PlayerControls.tsx` / `Range`)
- **Severidade:** baixa. O SPEC (Regras gerais) pede "Alvos de toque ≥ 44px", e o layout desktop (≥ 900px) também aparece em iPad e notebooks com tela de toque.
- **Lote:** main @ 0f2ffc6 (passe visual 62af5cf)
- **Status:** corrigido e verificado em `main` @ 0e69e8f (dev e compose, 1366px e 390px, 2026-12-15)

## Passos
1. `cd tests && node scripts/qa-env.mjs lote && node scripts/qa-env.mjs up`
2. `npx playwright test e2e/01-shell e2e/03-scan --project=e2e-desktop` (1366px)
3. Ou à mão: entrar, abrir Início ou Biblioteca e medir no DevTools.

## Esperado
Botões e sliders com área clicável de pelo menos 44px de altura (e de largura, nos botões).

## Obtido
| Controle | Tamanho |
|---|---|
| Avatar "Sua conta" (topo) | 36×36 |
| Slider "Progresso da faixa" (barra do player) | 456×18 |
| Slider "Volume" (barra do player) | 110×18 |

Em 390px tudo passa.

## Evidência
- `tests/.work/main-dev-run.log` e `tests/.work/main-compose-run.log`: `início: controles`, `biblioteca: controles`, `biblioteca com botão de scan: controles` (checagem suave, o resto do teste segue e passa).
- Teste: `tests/e2e/helpers.ts → expectAccessibleControls`.

## Sugestão
Manter o visual e aumentar só a área de toque: `h-11 w-11` no avatar (ou um `::before` com `inset:-4px`), e `h-11` no `<input type="range">` com a trilha de 4px desenhada por dentro (`::-webkit-slider-runnable-track` / `::-moz-range-track`).
