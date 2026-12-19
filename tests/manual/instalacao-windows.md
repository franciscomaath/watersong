# Roteiro manual: instalar e usar o app Windows (etapa 1)

Critérios de pronto do SPEC cobertos aqui:
- *"Instalado com o `.exe` num Windows limpo, sem Docker nem Java pré-instalados, abre como janela própria e mostra o assistente."*
- *"Abrir o app duas vezes não cria duas instâncias. 'Abrir com o Windows' liga e desliga."*
- *"Pelo Tailscale (iPhone), as Configurações não aparecem e `/api/settings/**` retorna 403."*

Quem executa: **Francisco**. Quem repassa: Tech Lead. Tempo: ~40 minutos (A a F na Área Restrita, G e H no PC de verdade).
O QA nunca instala nem executa o `.exe`: os testes automáticos cobrem a API e a tela; este roteiro cobre o que só existe com o app instalado.

Para cada passo marque ✅ ou ❌. Se der ❌: tire um print (Win+Shift+S), anote a hora e siga em frente.

## Antes de começar
- [ ] Instalador: `C:\Users\francisco\Desktop\workspace\watersong\dist\exe\Watersong-2.0.0.exe`, gerado pelo Tech Lead com `scripts\build-installer.ps1` a partir da `main` @ **ac8b491** (ou mais nova, se ele avisar). Use o arquivo só depois que o Tech Lead confirmar que esse build terminou; anote a data/hora e o tamanho do arquivo: ______
- [ ] **Área Restrita do Windows** (Windows Sandbox) ligada: Iniciar → "Ativar ou desativar recursos do Windows" → marcar **Área Restrita do Windows** → reiniciar. Ela é um Windows limpo e descartável: tudo some ao fechar, sem Java nem Docker.
- [ ] Uma pasta pequena com músicas para copiar para a Área Restrita (2 ou 3 álbuns bastam). Se preferir não usar músicas reais, peça ao Tech Lead as fixtures do QA (`tests\fixtures\library` e `library-hd`, áudios sintéticos).

## A. Windows limpo (Área Restrita)
1. [ ] Abrir **Área Restrita do Windows** no Iniciar.
2. [ ] Dentro dela, abrir o PowerShell e confirmar que não há Java nem Docker:
   ```powershell
   Get-Command java, docker -ErrorAction SilentlyContinue
   ```
   Esperado: **nada** aparece.
3. [ ] Copiar (Ctrl+C no PC, Ctrl+V na Área Restrita) o `.exe` e as 2 pastas de música para a Área de Trabalho da Área Restrita. Renomeie as pastas para `Musicas PC` e `Musicas HD`.

## B. Instalação e SmartScreen
4. [ ] Dar dois cliques no `.exe`. Aparece o aviso azul **"O Windows protegeu o computador"** (SmartScreen), porque o `.exe` não é assinado. Isso é esperado.
5. [ ] Clicar em **Mais informações** → **Executar assim mesmo**. O aviso mostra "Editor: Editor desconhecido": anote se mostrar outra coisa.
   (Na Área Restrita o SmartScreen às vezes não aparece; se não aparecer, anote "sem aviso" e siga. Na instalação no PC de verdade, passo G, confira de novo.)
6. [ ] O instalador **não pede senha de administrador** (instalação por usuário). Se pedir, ❌.
7. [ ] Ao terminar: existe **Watersong** no Menu Iniciar e um atalho na Área de Trabalho.
8. [ ] A pasta do programa fica dentro do seu usuário (ex.: `C:\Users\<você>\AppData\Local\Watersong`), não em `C:\Program Files`. Anote o caminho: ______

## C. Primeira execução (assistente)
9. [ ] Abrir pelo Menu Iniciar. Em até ~15 s abre uma **janela própria**, sem abas e sem barra de endereço (Edge em modo app), com o título Watersong.
10. [ ] A janela mostra o **assistente de primeira execução** (não a tela de login, não uma página de erro).
11. [ ] Passo "pastas": clicar em **Adicionar pasta** → abre o **seletor de pastas nativo do Windows** (o de verdade; nos testes automáticos ele é falso e só devolve 204, então este passo é o único que confere o real) → escolher `Musicas PC`. Repetir com `Musicas HD`. As duas aparecem na lista. Anotar se o seletor abriu na frente da janela do app.
12. [ ] Tentar adicionar uma subpasta de `Musicas PC` (ex.: a pasta de um álbum). Esperado: **recusa** com uma mensagem clara.
13. [ ] Passo "perfis": criar os 2 perfis (ex.: Francisco e o outro perfil), com senha (é a senha do acesso pelo iPhone).
14. [ ] Passo "ler a biblioteca": aparece o **progresso**, e ao terminar o app mostra o Início com os álbuns das **duas** pastas.
15. [ ] Tocar uma faixa de cada pasta: o som sai.
16. [ ] Fechar a janela e abrir de novo pelo Menu Iniciar: **não** mostra o assistente de novo; mostra **"Quem está ouvindo?"** (seletor de perfil, sem senha).

## D. Bandeja e instância única
17. [ ] Depois de fechar a janela, o ícone do Watersong (gota azul) continua na **bandeja** (perto do relógio; pode estar na setinha ^). A música/serviço não morreu.
18. [ ] Clicar com o botão direito no ícone. Anote os itens do menu: ______
    Esperado (SPEC; ac8b491): **Abrir**, **Ler biblioteca agora**, **Sincronizar agora** (cinza, desativado até a etapa 2) e **Sair**.
18b. [ ] Clicar em **Ler biblioteca agora**: em Configurações → Pastas, a hora da "última leitura" muda (ou aparece o progresso). Sem erro na tela.
19. [ ] **Abrir** (ou dois cliques no ícone) traz a janela.
20. [ ] Com a janela aberta, abrir o Watersong **de novo** pelo Menu Iniciar. Esperado: só traz/abre a janela; **não** aparece um segundo ícone na bandeja.
21. [ ] Gerenciador de Tarefas (Ctrl+Shift+Esc) → aba Processos: só **um** processo Watersong (o Edge da janela conta à parte).
22. [ ] Bandeja → **Sair**: o ícone some e `http://localhost:8090` (no Edge) não abre mais.

## E. Abrir com o Windows
23. [ ] Abrir o app → **Configurações** → **Sistema**. Aparecem: "Abrir com o Windows", porta e versão (anote a versão: ______).
24. [ ] Ligar **Abrir com o Windows**.
25. [ ] Conferir (opcional, só leitura) no PowerShell da Área Restrita:
    ```powershell
    reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v Watersong
    ```
    Esperado: aparece o caminho do Watersong.
26. [ ] Iniciar → Configurações do Windows → Aplicativos → **Inicialização**: Watersong aparece ligado.
27. [ ] Desligar **Abrir com o Windows** no app. O comando do passo 25 agora diz que **não encontrou** o valor, e o item some (ou fica desligado) em Inicialização.
28. Reiniciar para ver o app subir sozinho não dá na Área Restrita (ao reiniciar ela se apaga): isso fica para o PC de verdade (passos 36 e 37).

## F. Pasta offline (HD desconectado)
29. [ ] Fechar o app pela bandeja → **Sair**. Renomear `Musicas HD` para `Musicas HD fora` (simula tirar o HD).
30. [ ] Abrir o app. As faixas do HD **somem** do Início, da busca e dos álbuns; a pasta aparece como **offline** em Configurações → Pastas. As do PC continuam tocando.
31. [ ] Se havia um favorito de uma faixa do HD: na lista de favoritos ele aparece como **"não está neste aparelho"** e não deixa tocar.
32. [ ] Renomear de volta para `Musicas HD` e, em Configurações → Pastas, mandar ler de novo (ou esperar ~30 s). As faixas voltam **rápido** (sem reler tudo do zero).
33. [ ] Fechar a Área Restrita. (Ela apaga tudo: é o "desinstalar" de graça.)

## G. No PC de verdade (instalação definitiva)
⚠️ Hoje o Watersong do MVP (Docker) usa a porta **8090**, a mesma do app novo. Antes de instalar, combine com o Tech Lead: desligar o MVP **depois de exportar os dados** (`scripts\export-mvp.ps1`), ou mudar a porta do app em Configurações → Sistema.
34. [ ] Repetir os passos 4 a 16 no PC (com as suas pastas de música de verdade).
35. [ ] Configurações → **Importar dados do MVP** → escolher o JSON do `export-mvp.ps1`. Favoritos, playlists e histórico aparecem. Importar de novo: o app avisa que **já importou** (não duplica).
36. [ ] Ligar **Abrir com o Windows**, **reiniciar o PC** e entrar: o Watersong sobe sozinho (ícone na bandeja). Anote se a janela abre sozinha ou só o ícone: ______
37. [ ] Desligar **Abrir com o Windows**, reiniciar: **não** sobe sozinho.

## H. Acesso pelo iPhone (Tailscale)
Pré-requisito: o `tailscale serve` apontando para a porta do app novo (o Tech Lead passa o comando; hoje ele aponta para o MVP).
38. [ ] No iPhone, Safari → endereço do Tailscale do PC. Aparece a tela de **login com senha** (não o "Quem está ouvindo?").
39. [ ] Entrar com o seu usuário e senha. Início, busca e player funcionam.
40. [ ] O menu **não** mostra **Configurações**.
41. [ ] No Safari do iPhone, abrir `<endereço do Tailscale>/api/settings/system`. Esperado: erro **403** com "Disponível só no próprio computador" (não os dados do sistema).
42. [ ] Abrir `<endereço>/api/auth/profiles`. Esperado: **403** também (o seletor sem senha é só no PC).
43. [ ] Uma faixa que só existe no HD: com o HD desligado, no iPhone ela aparece como "não está neste aparelho" nos favoritos/playlists.
44. [ ] Depois, rodar o roteiro `tests/manual/iphone.md` (tela bloqueada e controles) contra o app novo.

## Resultado para o Tech Lead
Versão do instalador: ______  ·  Windows (Área Restrita / PC): ______  ·  Data: ______
Passos com ❌ (número + o que aconteceu): ______
Itens do menu da bandeja (passo 18): ______
Prints: ______
