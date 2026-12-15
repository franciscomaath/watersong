# BUG-008: nome longo de artista no "Agora tocando" é cortado sem "…"

- **Responsável:** Dev Front (`apps/web/src/pages/NowPlaying.tsx`, link do artista)
- **Severidade:** baixa (visual; nada estoura a largura)
- **Lote:** main @ 1a0f780 (correção do BUG-006)
- **Status:** aberto

## Passos
1. `cd tests && node scripts/qa-env.mjs lote && node scripts/qa-env.mjs up`
2. `npx playwright test e2e/04-agora-tocando` (1366px e 390px). O passo "nome de artista longo" põe ao lado do link uma cópia dele, com as mesmas classes, e o nome "Orquestra Sinfônica Experimental de Águas Profundas do Litoral Norte".

## Esperado
O nome é cortado com "…" no fim e continua dentro da tela.

## Obtido
O link agora é `flex min-h-11 items-center truncate`. Pela especificação do CSS, `text-overflow` só vale em contêiner de bloco, e em `display: flex` o texto vira um item anônimo. Resultado: o nome é cortado seco ("…Experiment"), sem "…".
A largura está certa: 390px → link de 16 a 270, 1366px → de 707 a 1059, sem rolagem lateral; altura de 44px.

## Evidência
- Capturas: `tests/.work/evidencia/artista-longo-390.png` e `artista-longo-1366.png`
- Logs: `tests/.work/close2-dev-run.log` e `tests/.work/close2-compose-run.log` (checagem suave `"…" não aparece com display flex`)

## Sugestão
Manter os 44px sem `flex` no texto. Duas opções: `block truncate py-2.5` no link (28px de linha + 20px de padding = 48px), ou deixar o link `flex min-h-11 items-center` e pôr o nome num `<span className="truncate">` com `min-w-0` no link.
