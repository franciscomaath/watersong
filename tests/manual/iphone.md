# Roteiro manual: iPhone (PWA, tela bloqueada, controles da tela de bloqueio)

Critério de pronto do SPEC: *"No iPhone (PWA), a música continua com a tela bloqueada e os controles da tela de bloqueio funcionam."*
Quem executa: **Francisco**, no iPhone dele. Quem repassa: Tech Lead. Tempo: ~20 minutos.
Quando: depois da tarefa 9 (PWA + Media Session). A parte A já pode ser feita com a página de teste da tarefa 2.

## Antes de começar
- [ ] PC com o Watersong rodando e acessível pelo Tailscale (ou Wi-Fi da casa) em **HTTPS** (o iOS só instala PWA e mantém sessão segura em HTTPS).
- [ ] Biblioteca com pelo menos 1 álbum de 3+ faixas, com capa, e faixas de 3+ minutos (as fixtures de teste são curtas demais; use a biblioteca de verdade).
- [ ] iPhone: anotar modelo e versão do iOS (Ajustes → Geral → Sobre). Modo silencioso **desligado**, volume a meio.
- [ ] Safari, não Chrome (no iOS só o Safari instala PWA de verdade).

Para cada passo marque ✅ ou ❌. Se der ❌: grave a tela (Central de Controle → Gravar Tela), anote a hora e siga em frente.

## A. No Safari (sem instalar)
1. [ ] Abrir o endereço do Watersong e tocar no seu perfil em "Quem está ouvindo?" (digite o PIN se o perfil tiver um). O seletor, o campo de PIN e o Início aparecem sem rolagem para os lados.
2. [ ] Tocar uma faixa. O som sai pelo alto-falante (e pelo fone, se conectado).
3. [ ] Arrastar a barra de progresso para o meio: a música pula sem travar.
4. [ ] Bloquear a tela (botão lateral). **A música continua** por 1 minuto inteiro.
5. [ ] Na tela bloqueada aparecem: título, artista, capa do álbum.

## B. Instalar como app (PWA)
6. [ ] Safari → Compartilhar → **Adicionar à Tela de Início**. Nome sugerido: "Watersong", ícone com a logo (não um print da página).
7. [ ] Abrir pelo ícone novo: abre em tela cheia, **sem a barra do Safari**. A barra de status e o rodapé não cobrem botões (área segura).
8. [ ] Continua logado (não pediu o perfil nem o PIN de novo). Se pediu, entrar e anotar.

## C. Tela bloqueada com o app instalado (o critério principal)
9. [ ] Tocar um álbum a partir da 1ª faixa.
10. [ ] Bloquear a tela. A música **continua tocando por pelo menos 3 minutos**.
11. [ ] Deixar a faixa acabar com a tela bloqueada: **a próxima começa sozinha**.
12. [ ] Na tela bloqueada: título, artista, álbum e **capa** corretos, e o tempo andando.
13. [ ] Controles da tela bloqueada:
    - [ ] Pausar → para. Tocar → volta do mesmo ponto.
    - [ ] Próxima faixa → pula e atualiza título e capa.
    - [ ] Faixa anterior → volta.
    - [ ] Arrastar a barrinha de tempo (se aparecer) → pula para o ponto certo.
14. [ ] Desbloquear: o app mostra a mesma faixa e o mesmo tempo que a tela de bloqueio.

## D. Interrupções
15. [ ] Com música tocando e a tela bloqueada, receber uma ligação (peça para alguém ligar) ou tocar um alarme: a música pausa. Depois de encerrar, dar play na tela bloqueada → volta.
16. [ ] Conectar e desconectar fone Bluetooth/com fio: ao desconectar, a música **pausa** (não sai no alto-falante de surpresa).
17. [ ] Controles do fone (play/pause e próxima) funcionam.
18. [ ] Trocar para outro app (ex.: WhatsApp) por 2 minutos: a música continua. Voltar ao Watersong: tudo certo.
19. [ ] Central de Controle (deslizar do canto superior direito): mostra a faixa e os controles funcionam.

## E. Histórico (registro de reprodução)
20. [ ] Ouvir uma faixa inteira com a tela bloqueada. Abrir o app → Início → "Continuar ouvindo" mostra essa faixa.
21. [ ] Fechar o app (deslizar para cima no seletor de apps) no meio de uma faixa. Reabrir: a faixa aparece em "Continuar ouvindo".

## F. Longa duração (opcional, recomendado)
22. [ ] Deixar um álbum inteiro (30+ min) tocando com a tela bloqueada. Não parou no meio.
23. [ ] Depois de 30 min parado, abrir o app: continua logado.

## G. Início vivo e tocagem infinita (etapa 1.5)
Com uma versão da `main @ 86ddb2a` ou mais nova e uma biblioteca de verdade (vários gêneros e décadas).
24. [ ] Início no iPhone: "Comece por aqui" (perfil sem nada tocado) ou "Álbum do dia", **Tocar tudo no aleatório**, e as linhas **Por gênero**, **Por década** e **Redescubra**, que **deslizam para o lado com o dedo** sem a página inteira andar para os lados. Os cartões são fáceis de tocar.
25. [ ] Tocar num **gênero**: toca faixas daquele gênero. **Tocar tudo no aleatório**: começa na hora.
26. [ ] Agora tocando → o interruptor **"Continuar com músicas parecidas"** aparece e responde ao toque. A lista "A seguir" mostra **"inclui sugestões"** quando há faixas sugeridas.
27. [ ] **O mais importante:** tocar um álbum curto (ou ir para a penúltima faixa), **bloquear a tela** e esperar o álbum acabar. A música **continua sozinha** com as sugestões, sem desbloquear. Na tela bloqueada, título e capa mudam para a faixa sugerida.
28. [ ] Com a tela bloqueada, já nas sugestões: **Próxima faixa** pula para outra sugestão e a música não para. Ficar ~10 minutos bloqueado: novas sugestões continuam entrando (a fila não acaba).
29. [ ] Desligar o interruptor, tocar um álbum até o fim com a tela bloqueada: a música **para** no fim do álbum. Religar.

## Resultado para o Tech Lead
Modelo/iOS: ______  ·  Rede: Tailscale / Wi-Fi  ·  Data: ______
Passos com ❌ (número + o que aconteceu): ______
Vídeos/prints: ______

Se o passo 10 ou 11 der ❌, o SPEC manda **parar e registrar**: é o risco principal do projeto (tarefa 2).
