# Roteiro manual: instalar e usar o app Windows (etapa 1)

Critérios de pronto do SPEC cobertos aqui:
- *"Instalado com o `.exe` num Windows limpo, sem Docker nem Java pré-instalados, abre como janela própria e mostra o assistente."*
- *"Abrir o app duas vezes não cria duas instâncias. 'Abrir com o Windows' liga e desliga."*
- *"Pelo Tailscale (iPhone), as Configurações não aparecem e `/api/settings/**` retorna 403."*

Quem executa: **Francisco**. Quem repassa: Tech Lead. Tempo: ~40 minutos no PC de verdade (+20 se fizer a parte opcional na Área Restrita).
O QA nunca instala nem executa o `.exe`: os testes automáticos cobrem a API e a tela; este roteiro cobre o que só existe com o app instalado.

Para cada passo marque ✅ ou ❌. Se der ❌: tire um print (Win+Shift+S), anote a hora e siga em frente.

**Mudança de 2026-12-20:** não existe mais senha. Cada perfil pode ter um **PIN de 4 dígitos** (opcional), pedido **só quando você abre pelo celular** e só para o perfil que tem PIN. No PC, tocar no perfil entra direto, sempre.

## Antes de começar
- [ ] Instalador: `C:\Users\francisco\Desktop\workspace\watersong\dist\exe\Watersong-<versão>.exe`, a **próxima versão depois da 2.0.2**, gerada pelo Tech Lead com `scripts\build-installer.ps1` a partir da `main` que ele avisar (com o ícone, o PIN e as correções dos BUG-019 e BUG-020). Use o arquivo só depois que o Tech Lead confirmar o build; anote versão, data/hora e tamanho: ______
- [ ] **Não desinstale a 2.0.2** que já está no PC: a parte A testa justamente a atualização por cima.
- [ ] Se o Watersong do MVP (Docker) ainda estiver ligado na porta **8090**, combine com o Tech Lead antes (exportar os dados com `scripts\export-mvp.ps1` e desligar o MVP, ou mudar a porta do app em Configurações → Sistema).

## A. Atualizar a 2.0.x sem desinstalar (BUG-019)
1. [ ] Com a 2.0.2 **aberta** (janela e ícone na bandeja), anote a versão em Configurações → Sistema: ______
2. [ ] Dar dois cliques no instalador novo. Se aparecer o aviso azul **"O Windows protegeu o computador"** (SmartScreen, o `.exe` não é assinado): **Mais informações** → **Executar assim mesmo**. Anote o "Editor" mostrado: ______
3. [ ] O instalador **não pede senha de administrador** (instalação por usuário). Se pedir, ❌.
4. [ ] A versão antiga **fecha sozinha** durante a instalação: o ícone dela some da bandeja **sem você clicar em Sair**, e o instalador **não** mostra erro de "arquivo em uso" nem pede para fechar o app à mão. Se pedir, ❌ (anote a mensagem).
5. [ ] Ao terminar, abrir o Watersong: Configurações → Sistema mostra a **versão nova**: ______
6. [ ] Seus dados continuam: pastas, perfis, favoritos e playlists de antes estão lá. **Não** aparece o assistente de primeira execução de novo.
7. [ ] Gerenciador de Tarefas (Ctrl+Shift+Esc) → Processos: só **um** Watersong (a versão nova).

## B. Ícone do app
8. [ ] Menu **Iniciar**: o Watersong aparece com o **ícone do app** (gota azul), não o ícone genérico branco de programa. Procurar "Watersong" na busca do Iniciar também mostra o ícone.
9. [ ] **Atalho** na Área de Trabalho: mesmo ícone.
10. [ ] Configurações do Windows → **Aplicativos** → Aplicativos instalados: Watersong aparece **com o ícone** e a versão nova.
11. [ ] Barra de tarefas (com a janela aberta) e bandeja: mesmo ícone.

## C. Primeira execução (assistente) e PIN
Para ver o assistente de novo no PC de verdade sem apagar seus dados, use a parte F (Área Restrita). No PC, confira o que dá:
12. [ ] Configurações → Pastas → **Adicionar pasta**: abre o **seletor de pastas nativo do Windows** **na frente** da janela do app (BUG-020: antes abria atrás). Se abrir atrás ou escondido na barra de tarefas, ❌. Cancelar.
13. [ ] Tentar adicionar uma subpasta de uma pasta que já está na lista (ex.: a pasta de um álbum). Esperado: **recusa** com uma mensagem clara.
14. [ ] Fechar a janela e abrir de novo pelo Menu Iniciar: mostra **"Quem está ouvindo?"** (seletor de perfil). Tocar no seu perfil **entra direto, sem pedir PIN**, mesmo que o perfil tenha PIN.

## D. PIN nas Configurações
15. [ ] Configurações → **Perfis**: cada perfil mostra se tem PIN, com os botões **Definir PIN** (sem PIN) ou **Trocar PIN** e **Tirar PIN** (com PIN).
16. [ ] **Definir PIN** no seu perfil: só aceita **4 dígitos**. Tente `123` e `12a4`: o app avisa e não salva. Salve um PIN de 4 dígitos (anote só para você).
17. [ ] O outro perfil fica **sem PIN** (ou tire com **Tirar PIN**).
18. [ ] Voltar ao "Quem está ouvindo?" no PC: os dois perfis entram **sem pedir PIN**.

## E. Bandeja, instância única e Abrir com o Windows
19. [ ] Fechar a janela: o ícone continua na **bandeja** (perto do relógio; pode estar na setinha ^).
20. [ ] Botão direito no ícone. Esperado: **Abrir**, **Ler biblioteca agora**, **Sincronizar agora** (cinza, desativado até a etapa 2) e **Sair**. Anote se diferente: ______
21. [ ] **Ler biblioteca agora**: em Configurações → Pastas, a hora da "última leitura" muda (ou aparece o progresso). Sem erro.
22. [ ] Com a janela aberta, abrir o Watersong **de novo** pelo Menu Iniciar: só traz a janela; **não** aparece um segundo ícone na bandeja.
23. [ ] Configurações → **Sistema**: ligar **Abrir com o Windows**. Configurações do Windows → Aplicativos → **Inicialização**: Watersong aparece ligado.
24. [ ] **Reiniciar o PC** e entrar: o Watersong sobe sozinho (ícone na bandeja). Anote se a janela abre sozinha ou só o ícone: ______
25. [ ] Desligar **Abrir com o Windows**, reiniciar: **não** sobe sozinho.
26. [ ] Configurações → **Importar dados do MVP** (se ainda não importou) → escolher o JSON do `export-mvp.ps1`. Favoritos, playlists e histórico aparecem. Importar de novo: o app avisa que **já importou** (não duplica).

## F. Opcional: Windows limpo (Área Restrita do Windows)
Só se quiser conferir "num Windows limpo, sem Java nem Docker" e o assistente do zero. A Área Restrita apaga tudo ao fechar.
27. [ ] Ligar a Área Restrita (Iniciar → "Ativar ou desativar recursos do Windows" → **Área Restrita do Windows** → reiniciar) e abri-la.
28. [ ] No PowerShell dela: `Get-Command java, docker -ErrorAction SilentlyContinue` → **nada** aparece.
29. [ ] Copiar o `.exe` e 2 pastas pequenas de música para a Área de Trabalho dela (`Musicas PC` e `Musicas HD`). Se preferir não usar músicas reais, peça ao Tech Lead as fixtures do QA (`tests\fixtures\library` e `library-hd`, áudios sintéticos).
30. [ ] Instalar. Abrir pelo Menu Iniciar: em até ~15 s abre uma **janela própria**, sem abas nem barra de endereço, com o **assistente de primeira execução**.
31. [ ] Passo "pastas": **Adicionar pasta** → seletor nativo **na frente** da janela → `Musicas PC`, depois `Musicas HD`. As duas aparecem.
32. [ ] Passo "perfis": criar 2 perfis. Cada um tem um campo **PIN (opcional)** com o texto *"Pedido só quando você abrir pelo celular. Deixe vazio para entrar sem PIN."* Dar PIN a um, deixar o outro vazio. Um PIN com 3 dígitos ou letra é recusado.
33. [ ] Passo "ler a biblioteca": aparece o **progresso** e, no fim, o Início com álbuns das **duas** pastas. Tocar uma faixa de cada: o som sai.
34. [ ] Pasta offline: bandeja → **Sair**, renomear `Musicas HD` para `Musicas HD fora`, abrir o app. As faixas do HD **somem** do Início e da busca; a pasta aparece **offline** em Configurações → Pastas; um favorito do HD aparece como **"não está neste aparelho"**. Renomear de volta e mandar ler: as faixas voltam **rápido**.
35. [ ] Fechar a Área Restrita.

## G. Acesso pelo iPhone (Tailscale)
Pré-requisito: o `tailscale serve` apontando para a porta do app novo (o Tech Lead passa o comando).
36. [ ] No iPhone, Safari → endereço do Tailscale do PC. Aparece **"Quem está ouvindo?"** com os 2 perfis. **Não** existe campo de senha.
37. [ ] Tocar no perfil **sem PIN**: entra direto. Início, busca e player funcionam. Sair (trocar de perfil).
38. [ ] Tocar no perfil **com PIN**: aparece o campo **PIN**. Digitar um PIN errado → mensagem **"PIN incorreto"** e não entra. Digitar o certo → entra.
39. [ ] O menu **não** mostra **Configurações**.
40. [ ] No Safari, abrir `<endereço do Tailscale>/api/settings/system`. Esperado: erro **403** com "Disponível só no próprio computador".
41. [ ] Bloqueio: sair, tocar no perfil com PIN e errar o PIN **5 vezes seguidas**. Na 6ª tentativa (mesmo com o PIN certo) o app diz para **esperar uns 5 minutos**. Enquanto isso, no **PC**, o mesmo perfil continua entrando direto (o bloqueio é só pelo celular).
42. [ ] Para não esperar: no PC, Configurações → Perfis → **Trocar PIN** desse perfil. No iPhone, o PIN novo entra na hora.
43. [ ] Uma faixa que só existe no HD: com o HD desligado, no iPhone ela aparece como "não está neste aparelho" nos favoritos/playlists.
44. [ ] Depois, rodar o roteiro `tests/manual/iphone.md` (tela bloqueada e controles) contra o app novo.

## H. Início vivo e tocagem infinita (etapa 1.5)
Use uma versão gerada a partir da `main @ 86ddb2a` ou mais nova, com uma biblioteca de verdade com vários gêneros e décadas (a sua, ou a pasta `C:\Users\francisco\Desktop\workspace\watersong\biblioteca`, com 916 faixas). Os testes automáticos já cobrem as regras; aqui é o "parece certo?" com músicas de verdade.
45. [ ] Entrar com um perfil que **nunca tocou nada** (ex.: o perfil novo da parte F). O Início mostra **"Comece por aqui"** com um álbum que tem capa, o botão **"Tocar tudo no aleatório"** e as linhas **Por gênero**, **Por década** e **Redescubra**. Não aparece "Álbum do dia".
46. [ ] As linhas fazem sentido: até 8 gêneros, sem nomes estranhos (números, "(17)", gêneros repetidos com acento ou maiúscula diferente). Um gênero com "/" no nome, como "Rap/Hip Hop", aparece **inteiro**, não partido em dois. Décadas da mais antiga para a mais nova (ex.: "Anos 80", "2000s"). Anote algum gênero ou década que parece errado: ______
47. [ ] **Tocar tudo no aleatório**: começa a tocar na hora, e as primeiras 10 faixas não repetem o mesmo artista em seguida.
48. [ ] Clicar num **gênero** (ex.: Rock): as faixas que tocam e a fila são **desse gênero**. Fazer o mesmo com uma **década**.
49. [ ] Tocar um **álbum** a partir da 1ª faixa e pular até a última (ou esperar). Quando o álbum acaba, a música **continua sozinha** com faixas parecidas. Na **Fila** aparece a parte **"Sugestões"**, sem faixas repetidas do álbum. A primeira sugestão é de **outro artista**.
50. [ ] As sugestões "combinam": a maioria é do mesmo gênero ou de artistas próximos, e nenhum artista aparece mais de 3 vezes no lote. Anote se parecer aleatório demais: ______
51. [ ] Agora tocando (ou a Fila) → desligar **"Continuar com músicas parecidas"**. Tocar outro álbum até o fim: a música **para** no fim do álbum. Fechar e abrir o app: o interruptor continua **desligado**. Religar.
52. [ ] **Repetir: fila** ligado + interruptor ligado: no fim do álbum ele **volta à 1ª faixa** (repetir manda); não entram sugestões. **Repetir: faixa**: a mesma faixa repete.
53. [ ] No dia seguinte (ou depois de ouvir algumas faixas), o Início troca "Comece por aqui" por **"Álbum do dia"**, e o álbum do dia **não** é um que você ouviu nos últimos dias.

## Resultado para o Tech Lead
Versão antiga → nova: ______ → ______  ·  PC / Área Restrita: ______  ·  Data: ______
Passos com ❌ (número + o que aconteceu): ______
Itens do menu da bandeja (passo 20): ______
Prints: ______
