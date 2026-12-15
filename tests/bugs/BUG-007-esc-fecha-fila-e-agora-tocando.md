# BUG-007: Esc com a Fila aberta fecha também o "Agora tocando"

- **Responsável:** Dev Front (`apps/web/src/pages/NowPlaying.tsx` e `components/QueueDrawer.tsx`)
- **Severidade:** baixa (teclado/acessibilidade: o Esc deve fechar só a camada de cima)
- **Lote:** main @ 0e69e8f
- **Status:** corrigido e verificado em `main` @ 1a0f780 (dev e compose, 1366px e 390px, 2026-12-15)

## Passos
1. Tocar uma faixa e abrir o Agora tocando.
2. Clicar em "Fila" (a gaveta abre por cima).
3. Apertar Esc.

## Esperado
Só a Fila fecha; o Agora tocando continua aberto, com o foco de volta nele.

## Obtido
As duas camadas fecham juntas e a tela volta para a página de baixo. Os dois componentes registram `keydown` Escape na `window` e nenhum verifica se há outra camada por cima.

## Evidência
- `e2e/04-agora-tocando.spec.ts`, passo "Fila abre por cima…": `Esc na Fila não pode fechar o Agora tocando` (checagem suave), em 1366px e 390px, dev e compose.
- Logs: `tests/.work/final-dev-run.log`, `tests/.work/final-compose-run.log`.

## Sugestão
No `NowPlaying`, ignorar o Esc quando `useUi.getState().queueOpen` for verdadeiro (ou a Fila chamar `e.stopImmediatePropagation()` e registrar o listener em fase de captura).
