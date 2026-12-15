# BUG-003: diálogos (`<dialog>`) não têm nome acessível

- **Responsável:** Dev Front (`apps/web/src/components/Dialog.tsx`)
- **Severidade:** baixa (acessibilidade: o leitor de tela anuncia só "diálogo", sem o título; o VoiceOver do iPhone também)
- **Lote:** main @ 622633d (tarefa 8)
- **Status:** corrigido e verificado em `main` @ 0f2ffc6 (dev e compose, 1366px e 390px, 2026-12-15)

## Passos
1. `cd tests && node scripts/qa-env.mjs up` e abrir http://localhost:5174, entrar como `qa_ana`.
2. Biblioteca → Álbuns → Águas de Teste → botão "+" de Correnteza ("Adicionar Correnteza a uma playlist").
3. Inspecionar a árvore de acessibilidade do diálogo (DevTools → Accessibility) ou rodar o teste abaixo.
O mesmo vale para "Renomear playlist" e "Apagar …?".

## Esperado
`role=dialog` com nome "Adicionar à playlist" (título do `<h2>`), por exemplo `aria-labelledby` apontando para o `h2`.

## Obtido
`role=dialog` sem nome (`getByRole('dialog', { name: 'Adicionar à playlist' })` não encontra nada).

## Evidência
- Teste: `tests/e2e/02-fluxo.spec.ts`, passo "criar playlist com a faixa" (verificação soft `toHaveAccessibleName`), desktop e 390px.
- Comando: `cd tests && npx playwright test --project=e2e-desktop e2e/02-fluxo.spec.ts`

## Sugestão
Em `Dialog.tsx`: `const id = useId()`, `<dialog aria-labelledby={id}>` e `<h2 id={id}>`.
