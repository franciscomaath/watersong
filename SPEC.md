# Watersong — v2 (app instalado + sincronização)

> O SPEC do MVP (concluído) foi arquivado em `docs/spec-mvp.md`. O que estiver lá e não for contrariado aqui continua valendo (design, protótipo, regras de UI).

## 🔒 Limite de pastas (regra absoluta)
Todo o trabalho acontece **somente** dentro de `C:\Users\francisco\Desktop\workspace`. Nenhum agente lê, cria, altera, move ou apaga **nada** fora dessa pasta, nem instala nada no computador. As regras detalhadas estão em `CLAUDE.md`, na seção "Limite de pastas", e valem acima de qualquer tarefa deste SPEC.

## Objetivo
Transformar o Watersong num **app instalado** (`.exe` no Windows, depois `.apk` no Android). Cada app toca as músicas das **pastas do próprio aparelho** e funciona **sem internet**. Um **hub na Oracle Cloud** sincroniza **só dados** (favoritos, playlists, histórico) em segundo plano, quando houver internet. O iPhone continua usando o **PWA**, servido pelo app do Windows (via Tailscale).

## Escopo
- **Etapa 1: app Windows** (o pedido do pai do Francisco)
  - SQLite no lugar do Postgres.
  - **Várias pastas de música**, adicionadas e removidas nas Configurações.
  - Instalador `.exe`, ícone na bandeja, abrir junto com o Windows (opcional).
  - Tela de primeira execução.
  - O banco já nasce pronto para a sincronização (chave lógica + colunas de sync).
- **Etapa 1.5: início vivo e tocagem infinita** (pedido do Francisco, 2026-12-20)
  - Início com conteúdo mesmo sem nada tocado: álbum em destaque, "Tocar tudo no aleatório", linhas por gênero, por década e "Redescubra".
  - Tocagem infinita: ao acabar a fila, o player continua com músicas parecidas (liga/desliga).
- **Etapa 2: hub + sincronização**
  - `apps/hub` na Oracle (Spring Boot + Postgres).
  - Sincronização em segundo plano no app Windows.
- **Etapa 3: Android** (desenhada aqui; as tarefas entram num SPEC próprio)
  - Capacitor com o mesmo React, SQLite local, MediaStore e sync nativo em Kotlin (WorkManager).
- **Não entra:**
  - sincronizar arquivos de áudio;
  - app nativo de iPhone;
  - recomendação personalizada (aprendizado por perfil, "feito para você"); fica para depois do hub. A etapa 1.5 usa só regras simples sobre a biblioteca.

## Stack e decisões
| Decisão | Escolha | Por quê |
|---|---|---|
| App Windows | O `apps/api` atual (Spring Boot 4 + Java 21) passa a servir também o build do `apps/web`, empacotado com **jpackage** | Reaproveita quase todo o MVP e é a stack do autor |
| Banco local | **SQLite** (`sqlite-jdbc` + dialeto da comunidade Hibernate + Flyway), modo WAL | Instalação sem Docker e sem serviço extra |
| Pasta de dados | `WATERSONG_DATA_DIR`; no app instalado, `%LOCALAPPDATA%\Watersong` (banco, cache de capas, logs, config) | Fora da pasta de instalação, sobrevive a atualizações |
| Rede | Escuta só em `127.0.0.1:8090` (porta configurável). O celular acessa via `tailscale serve` | Nada exposto na rede local |
| Janela | Abre com `msedge --app=http://localhost:8090` (janela sem barra de navegador); se falhar, o navegador padrão | O Edge existe em todo Windows; parece um programa |
| Busca | **FTS5** (`unicode61 remove_diacritics 2`, prefixos) + **camada de tolerância a erro** em Java (distância de edição sobre os candidatos normalizados) | O SQLite não tem `pg_trgm`; mantém "joao" → "João" e "coreteza" → "Correnteza" |
| Identidade da música | **Chave lógica** `track_key` (ver Modelo de dados) | A mesma música em FLAC no PC e em MP3 no celular é reconhecida como a mesma |
| Sincronização | Só dados. Hub próprio (`apps/hub`): **envia → recebe**, versão sequencial no hub, vence a edição mais recente | 2 usuários e poucos dados; um sync próprio é simples e não depende de serviço externo |
| Hub | Spring Boot + Postgres + Caddy (HTTPS automático) em Docker na VM Oracle (Always Free) | O hub precisa ficar sempre ligado; o PC não fica |
| Login no hub | Token por aparelho e perfil, obtido uma vez com usuário/senha do hub | Separado do login local; revogável por aparelho |
| Android (etapa 3) | Capacitor + mesmo React; camada `DataSource` local; sync em Kotlin no WorkManager (condição: rede conectada) | O JavaScript não roda com o app fechado; o WorkManager roda |
| iPhone | Continua no PWA, servido pelo app Windows | Sem custo de conta de desenvolvedor Apple |

## Alternativas descartadas
- **Docker no PC do usuário:** pesado e frágil para um usuário leigo.
- **Postgres embutido no app:** mais peso e processos para gerenciar; o SQLite resolve.
- **Tauri 2 / Kotlin Multiplatform:** exigiriam reescrever o back-end ou a interface.
- **Sincronizar arquivos de áudio:** exigiria armazenamento grande na nuvem.
- **PowerSync:** mais um serviço para hospedar; o volume de dados não justifica.
- **Hash do arquivo como identidade:** o mesmo álbum em formatos diferentes não bateria.

## Modelo de dados

### Chave lógica da música (`track_key`)
`track_key` = SHA-1 (hex) de `norm(artista_principal) + "|" + norm(título)`.

- **`norm`:**
  - NFKD, remove acentos, minúsculas;
  - remove trechos entre parênteses ou colchetes **e** sufixos após " - " que contenham `remaster`, `remastered`, `remasterizado`, `deluxe`, `mono`, `stereo`, `version`/`versão` + ano, ou só um ano;
  - o travessão (" – " e " — ") vale como " - " (ex.: "– Remastered 2011" sai igual a "- Remastered 2011");
  - remove `feat.`/`ft.`/`featuring` e o que vem depois **até fechar o parêntese ou colchete em que está** (ou até o fim, se estiver solto);
  - remove pontuação e junta espaços.
  - **Mantém** `live`/`ao vivo`/`acoustic`/`acústico`: são versões diferentes. Ex.: "Música (feat. X) (Ao Vivo)" tem a mesma chave de "Música (Ao Vivo)", e não a da versão de estúdio.
- **`artista_principal`:** o artista da faixa até o primeiro `;`, ` feat`, ` ft.` ou `/` (ex.: "Djavan feat. Alcione" → "Djavan"). O `&` é mantido (ex.: "Simon & Garfunkel").
- **Duração só desempata:** se houver mais de uma faixa local com a mesma chave, vale a de duração mais próxima.
- Implementação com **testes de tabela** (entrada → chave esperada), incluindo exemplos com "(2015 Remaster)" e "- Remastered 2011".

### Tabelas locais (SQLite, app Windows)
- `library_roots`: id, path (absoluto; **único lugar** com caminho absoluto), label, enabled, status (`online` | `offline`), last_scan_at.
- `artists`, `albums`: como no MVP.
- `tracks`: como no MVP + `root_id`, `track_key` (indexado). Única por (`root_id`, `rel_path`).
- `track_fts`: tabela FTS5 (título, artista, álbum, gênero) mantida pelo scanner.
- `users`: id (UUID, igual ao do hub depois de conectado), username, password_hash, display_name.
- `app_settings`: chave/valor (porta, abrir com Windows, URL do hub, último `version` recebido por usuário).
- `sync_tokens`: user_id, device_id, token (protegido), hub_url.

### Tabelas sincronizadas (iguais no local e no hub)
Todas têm: `id` (UUID v7 gerado no aparelho), `user_id`, `updated_at` (UTC, ms), `deleted` (bool), `device_id`. No local também `dirty` (bool) e, no hub, `version` (bigint, sequência global).
- `favorites`: único por (`user_id`, `track_key`) + cópia do título, artista, álbum e duração.
- `playlists`: name.
- `playlist_items`: playlist_id, `track_key` + cópia do título e artista, `position` (**índice fracionário**, texto ordenável).
- `plays`: `track_key` + cópia, started_at, played_ms, source. **Só inserção.**

Favoritos, playlists e plays passam a referenciar `track_key`, não o id local da faixa. Item cuja chave não existe no aparelho aparece como **"não está neste aparelho"**.

### Regras de conflito
- **Vence o `updated_at` maior**; em empate, o maior `device_id`.
- Excluir = `deleted = true` (nunca apagar a linha sincronizada).
- `plays` nunca conflitam: inserir ignorando id repetido.
- Reenviar a mesma mudança é seguro (idempotente).

## API

### Novos endpoints do app (detalhar em `docs/api-contract.md`)
- Pastas:
  - `GET /api/settings/roots`
  - `POST /api/settings/roots/pick`: abre o seletor nativo do Windows e retorna a pasta escolhida.
  - `POST /api/settings/roots`
  - `DELETE /api/settings/roots/{id}`
  - `POST /api/settings/roots/{id}/scan`
- Sistema: `GET/PATCH /api/settings/system` (abrir com Windows, porta, versão).
- Sincronização: `GET /api/sync/status`, `POST /api/sync/connect` (usuário/senha do hub → token), `POST /api/sync/now`.
- `GET /api/setup/state` e `POST /api/setup`: primeira execução.

**Rotas só locais** (`/api/settings/**`, `/api/setup/**`): só aceitas quando o `Host` é `localhost`/`127.0.0.1` **e** não há `X-Forwarded-For`, `Forwarded` nem cabeçalhos `Tailscale-*`. O `tailscale serve` também chega por 127.0.0.1, então olhar o IP de origem não basta. Pelo celular, essas telas ficam ocultas e as rotas retornam 403.

### Hub (`apps/hub`)
- `POST /hub/auth/device {username, password, deviceName}` → `{deviceId, token}`
- `POST /hub/sync/push {changes:[{table, row}]}` → `{accepted, versionAfter}`
- `GET /hub/sync/pull?since={version}&limit=500` → `{changes, nextVersion, hasMore}`
- Usuários do hub criados por configuração (como os perfis do MVP). Login com limite de tentativas.

## Sincronização no app Windows
1. **Quando roda:** ao abrir o app, a cada 5 min e ~30 s depois de qualquer mudança local (debounce). Só com hub configurado.
2. **Sem internet:** tentativa com timeout curto; se falhar, espera crescente (até 30 min). Nenhum erro aparece para o usuário além do status.
3. **Ordem:** **envia** as linhas `dirty` em lotes → marca como limpas → **recebe** desde o último `version`, em páginas, aplicando a regra de conflito → salva o novo `version`.
4. **Status** nas Configurações: última sincronização, pendências, erro atual, botão "Sincronizar agora".

## App Windows: comportamento
- **Instalação:** jpackage, instalação por usuário (sem admin), atalho no Menu Iniciar. O `.exe` não é assinado: o README explica o aviso do SmartScreen.
- **Instância única:** abrir de novo só traz a janela.
- **Bandeja:** Abrir, Ler biblioteca agora, Sincronizar agora, Sair.
- **Abrir com o Windows:** chave em `HKCU\...\Run`, ligada ou desligada nas Configurações.
- **Primeira execução:** escolher pastas → criar os 2 perfis → ler a biblioteca (com progresso).
- **Pastas**
  - Pasta dentro de outra já cadastrada é recusada.
  - Pasta indisponível (HD desconectado) fica **offline**: as faixas são escondidas, não apagadas.
  - Remover a pasta tira as faixas do catálogo.
  - Arquivo que sumiu de uma pasta **online** sai do catálogo no próximo scan. Favoritos, playlists e plays continuam, pela chave.

## Tarefas (em ordem)

### Etapa 1: app Windows
- [x] 1. **Tech Lead:**
  - mover o SPEC do MVP para `docs/spec-mvp.md`;
  - atualizar `docs/api-contract.md` (novos endpoints, rotas só locais, `track_key` nas respostas de favoritos, playlists e plays);
  - aplicar o novo `CLAUDE.md` e configurar os caches dentro do workspace.
- [x] 2. **Back:** SQLite + Flyway (novo baseline para SQLite com todas as tabelas acima, FTS5 e colunas de sync), Spring Session JDBC no SQLite e `WATERSONG_DATA_DIR`. Remover a dependência de Postgres do app.
- [x] 3. **Back:** `track_key` (normalização + testes de tabela) e favoritos/playlists/plays por chave; seletor de perfil local (`/api/auth/profiles`, `/api/auth/select`) e importação dos dados do MVP (`POST /api/settings/import/mvp`).
- [x] 4. **Back:** `library_roots`
  - scanner de várias pastas;
  - status offline;
  - remoção de pasta e de arquivos sumidos;
  - recusa de pasta dentro de outra;
  - seletor nativo (`POST /api/settings/roots/pick`) e o guarda das rotas só locais.
- [x] 5. **Back:** busca FTS5 + tolerância a erro, mantendo os critérios do MVP.
- [x] 6. **Back:** servir o build do `apps/web` pelo próprio jar, escutar só em 127.0.0.1, porta configurável.
- [x] 7. **Front:**
  - tela **Configurações** (Pastas, Sistema e uma seção Sincronização ainda desativada);
  - **assistente de primeira execução**;
  - estado "não está neste aparelho";
  - ocultar configurações locais quando o acesso é remoto;
  - refatorar o acesso a dados para uma interface **`DataSource`** (implementação HTTP hoje; a local entra na etapa 3);
  - seletor de perfil ("Quem está ouvindo?") no acesso local e botão "Importar dados do MVP" nas Configurações.
- [ ] 8. **Back + Tech Lead:** empacotamento *(Código e instalador prontos em `dist\exe`; falta o roteiro manual do Francisco, `tests/manual/instalacao-windows.md`.)*
  - jpackage (instalação por usuário);
  - bandeja;
  - instância única;
  - abertura via `msedge --app`;
  - "abrir com o Windows";
  - logs em `WATERSONG_DATA_DIR`;
  - script `build-installer` que gera o `.exe` dentro do workspace.
- [x] 9. **QA:** *(Aprovada pelo QA em main @ ac8b491: contrato 426/426, e2e 32/32, track_key 75/75. C1, C6 e C5 no iPhone ficam no roteiro manual.)*
  - fixtures com **2+ pastas**;
  - simulação de pasta offline;
  - testes da `track_key`;
  - regressão dos critérios do MVP com SQLite;
  - teste das rotas só locais (incluindo cabeçalhos de proxy);
  - roteiro manual de instalação para o Francisco rodar.

### Etapa 1.5: início vivo e tocagem infinita
Contrato em `docs/api-contract.md` §3.10. Pode correr junto com o fechamento da tarefa 8.
*(14 a 16 aprovadas pelo QA em main @ 86ddb2a: contrato 477/477, e2e 52/52, jar empacotado 52/52. Biblioteca real: 916 faixas, 94% com gênero, 99% com ano. Ficam no roteiro manual: o destaque trocar de um dia para o outro e o iPhone real.)*
- [x] 14. **Back:**
  - `GET /api/discover/home` (destaque do dia, gêneros, décadas, "Redescubra"), com semente diária por perfil;
  - `POST /api/radio/next` (próximas faixas parecidas, com filtro opcional de gênero ou década);
  - regra de "pulou" (abaixo) aplicada na rádio;
  - relatório de cobertura das tags `genre` e `year` na biblioteca de teste (só leitura, dados do workspace).
- [x] 15. **Front:**
  - Início: botão "Tocar tudo no aleatório"; destaque "Comece por aqui" quando não há nada tocado (senão "Álbum do dia"); linhas "Por gênero", "Por década" e "Redescubra"; clicar num gênero ou década inicia a rádio filtrada;
  - player: chave "Continuar com músicas parecidas" (ligada por padrão, salva no aparelho); com 2 faixas ou menos restando, repetir desligado e a chave ligada, busca `radio/next` e acrescenta à fila;
  - fila mostra a seção "Sugestões";
  - mocks MSW das rotas novas.
- [x] 16. **QA:** contrato das rotas novas, e2e do início vazio e com histórico, tocagem infinita (fila acaba e continua; chave desligada para; repetir "tudo" tem prioridade) e itens no roteiro manual.

### Etapa 2: hub + sincronização
- [ ] 10. **Back:** `apps/hub`
  - tabelas sincronizadas + `devices` + `version`;
  - push/pull com a regra de conflito;
  - tokens por aparelho;
  - testes de integração (Testcontainers).
- [ ] 11. **Tech Lead:** `deploy/hub/` (compose com hub + Postgres + Caddy, backup diário com `pg_dump`, `.env.example`) e o passo a passo de deploy na Oracle no README. **Quem executa o deploy é o Francisco.**
- [ ] 12. **Back:** sincronizador no app Windows (agenda, debounce, espera crescente, lotes, status). **Front:** seção Sincronização (URL do hub, conectar perfil, status, "Sincronizar agora").
- [ ] 13. **QA:**
  - dois apps contra um hub de teste: favoritar offline nos dois e reconectar;
  - mover itens de playlist nos dois;
  - reenvio idempotente;
  - plays sem duplicar;
  - hub fora do ar → o app segue normal.

## Critérios de pronto
**Etapa 1**
- Instalado com o `.exe` num Windows limpo, sem Docker nem Java pré-instalados, abre como janela própria e mostra o assistente.
- Duas pastas cadastradas são lidas. Desconectar uma esconde as faixas dela; reconectar traz de volta sem reler tudo.
- Busca: "joao" → "João", "coreteza" → "Correnteza".
- Favorito de uma faixa removida continua na lista como "não está neste aparelho".
- Pelo Tailscale (iPhone), as Configurações não aparecem e `/api/settings/**` retorna 403.
- Abrir o app duas vezes não cria duas instâncias. "Abrir com o Windows" liga e desliga.
- Todos os critérios de player, stream e perfis do MVP continuam passando.

**Etapa 1.5**
- Perfil novo, sem nada tocado: o Início mostra destaque, "Tocar tudo no aleatório" e pelo menos uma linha de gênero ou década (se a biblioteca tiver tags).
- O destaque e o "Redescubra" mudam de um dia para o outro e ficam iguais no mesmo dia.
- Tocar um álbum até o fim com a chave ligada: a música segue sem parar, sem repetir faixa da fila, e nunca o mesmo artista duas vezes seguidas (quando houver outro).
- Chave desligada: para no fim da fila, como antes. Repetir "tudo" ou "uma" tem prioridade sobre a chave.
- Funciona igual no PC e no iPhone.

**Etapa 2**
- Favoritar offline no app A e no app B: ao voltar a internet, os dois convergem para o mesmo estado.
- Desligar o hub não afeta nada além do status de sincronização.
- Reenviar o mesmo lote não duplica nada.

## Etapa 3 (Android): desenho, sem tarefas ainda
- `apps/mobile` com Capacitor, empacotando o `apps/web`.
- `LocalDataSource`:
  - SQLite (mesmo schema das tabelas sincronizadas + catálogo);
  - catálogo a partir do **MediaStore** (permissão `READ_MEDIA_AUDIO`);
  - busca FTS5 + a mesma tolerância a erro em TS.
- **Primeira tarefa da etapa:** testar o **áudio em segundo plano** com plugin nativo (notificação de mídia + tela de bloqueio). Se falhar, rever a abordagem antes de seguir.
- Sync em Kotlin no **WorkManager** (rede conectada; periódico ≥ 15 min, mais uma execução após cada mudança), lendo o mesmo arquivo SQLite.

## Decisões tomadas (Francisco, 2026-12-16)
- **WiX:** cópia portátil do WiX 3.14 em `workspace\.tools\wix314` (o jpackage do JDK 21 exige o WiX 3). Entra no `PATH` só durante o `scripts\build-installer.ps1`.
- **Domínio do hub:** subdomínio gratuito do **DuckDNS** (HTTPS pelo Caddy).
- **Login:** **seletor de perfil sem senha** (`/api/auth/profiles`, `/api/auth/select`). Cada perfil tem um **PIN opcional de 4 dígitos**, pedido só no acesso remoto (Tailscale); sem PIN, entra direto. *(Atualizado em 2026-12-20; substitui a senha.)*
- **Dados do MVP:** **não importar** (poucos dados, não compensa). *(Atualizado em 2026-12-20.)* A rota `POST /api/settings/import/mvp` e o botão ficam no código, sem uso; podem sair numa limpeza futura.
- **Início vivo e tocagem infinita:** entram agora, como etapa 1.5, antes do hub. *(2026-12-20.)*
- **Regra de "pulou"** (padrão do Tech Lead, 2026-12-20; o Francisco pode mudar): um play é "pulado" quando `playedMs` < 30 s **e** < 50% da duração. A rádio evita faixas puladas 2 vezes ou mais nos últimos 30 dias.
- **Plays da tocagem infinita** usam `source: "queue"` (sem mudar o banco nem o hub).

## Dúvidas em aberto
- Nenhuma no momento.
