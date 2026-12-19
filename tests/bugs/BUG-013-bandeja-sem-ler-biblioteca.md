# BUG-013: menu da bandeja sem "Ler biblioteca agora"

- **Responsável:** Dev Back (SPEC tarefa 8, "App Windows: comportamento" › Bandeja)
- **Severidade:** baixa (dá para reler pelas Configurações)
- **Lote do defeito:** `main` @ d844874
- **Status:** aberto (2026-12-19). Achado lendo o código; o QA não executa o `.exe`. Confirmação no roteiro `tests/manual/instalacao-windows.md`, passo 18.

## Passos
1. Instalar o app, fechar a janela.
2. Botão direito no ícone da bandeja.

## Esperado (SPEC)
Itens **Abrir**, **Ler biblioteca agora**, **Sincronizar agora** (etapa 2; pode ficar desativado até lá) e **Sair**.

## Obtido (código)
`apps/api/src/main/java/com/watersong/system/AwtTray.java`: o menu só tem "Abrir Watersong" e "Sair".

## Evidência
`AwtTray.java`, linhas 29 a 36 em d844874.

## Como verificar a correção
Teste do Dev Back sobre a montagem do menu (sem área de trabalho) e o passo 18 do roteiro manual.
