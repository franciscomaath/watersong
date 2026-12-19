# BUG-013: menu da bandeja sem "Ler biblioteca agora"

- **Responsável:** Dev Back (SPEC tarefa 8, "App Windows: comportamento" › Bandeja)
- **Severidade:** baixa (dá para reler pelas Configurações)
- **Lote do defeito:** `main` @ d844874
- **Status:** corrigido no código em `main` @ ac8b491 (e6662d3); conferência visual pendente no roteiro manual (passos 18 e 18b)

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

## Verificação final (2026-12-19, `main` @ ac8b491)
Menu da bandeja no código: Abrir / Ler biblioteca agora / Sincronizar agora (desativado) / Sair. O QA não executa o app instalado; quem confere é o Francisco em `manual/instalacao-windows.md`, passos 18 e 18b.
