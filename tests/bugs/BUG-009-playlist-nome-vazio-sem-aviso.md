# BUG-009: "Criar" playlist com nome vazio não faz nada e não avisa

- **Responsável:** Dev Front (`apps/web/src/pages/Library.tsx` e diálogo "Adicionar à playlist" em `TrackRow.tsx`)
- **Origem:** relato do Francisco ("Criar" na /library parecia não funcionar), repassado pelo Tech Lead
- **Severidade:** média (o usuário acha que o botão está quebrado)
- **Lote do defeito:** main @ 0405095
- **Status:** corrigido e verificado em `main` @ e2a4592 (dev e compose, 1366px e 390px, 2026-12-16)

## Passos
1. Entrar, abrir **Biblioteca** (filtro Playlists).
2. Deixar o campo "Nova playlist" vazio (ou só com espaços) e tocar em **Criar**.
3. Repetir no diálogo do "+" de uma faixa ("Adicionar à playlist").

## Esperado
Não cria a playlist, foca o campo e explica o motivo (aviso lido pelo leitor de tela).

## Obtido (0405095)
Nada acontece: nenhuma mensagem, nenhum foco. Na Biblioteca e no diálogo o formulário ignorava o envio em silêncio.
Evidência: `e2e/06-playlist-nome-vazio` falha nos 2 lugares, em 1366px e 390px (`tests/.work/busca-old-e2e.log`: não aparece o alerta).

## Correção (feat/web 21574ec, main e2a4592)
Novo `NewPlaylistForm`, usado nos 2 lugares: nome vazio foca o campo, `aria-invalid="true"` e mostra
"Digite um nome para a playlist" (`role="alert"`, ligado ao campo por `aria-describedby`).

## Verificação (main @ e2a4592)
`e2e/06-playlist-nome-vazio`, 1366px e 390px, dev e compose `-p wsqa`: tudo passa.
- Nome vazio e só espaços, na Biblioteca e no diálogo: aviso, foco no campo, `aria-invalid`, descrição acessível, nenhuma playlist criada; ao digitar, o aviso some.
- Biblioteca: a playlist aparece na hora na lista (sem recarregar) e, no desktop, na lateral; o campo limpa; criada uma vez só.
- Diálogo: cria, mostra "Adicionada a …" e a playlist tem exatamente a faixa (Correnteza).
- Sem rolagem lateral; alvos ≥ 44px.
- Logs: `tests/.work/busca-dev-run.log`, `tests/.work/busca-compose-run.log`.
- Fica com o Francisco: toque real no iPhone com o teclado aberto.

## Observação (sem impacto hoje)
O aviso usa `id="np-empty"` fixo. Se um dia houver 2 formulários na mesma tela, o `aria-describedby` aponta para o primeiro (`useId` resolve).
