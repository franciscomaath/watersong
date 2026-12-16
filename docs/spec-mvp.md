# Watersong — MVP (arquivado)

> **Arquivado na v2.** O MVP foi concluído (todas as tarefas abaixo). O SPEC em vigor é o [`SPEC.md`](../SPEC.md) da raiz; o que estiver aqui e não for contrariado lá continua valendo (design, protótipo, regras de UI). O contrato de API descrito aqui foi substituído pela v2 em [`api-contract.md`](api-contract.md).

## Objetivo
Web player de músicas que toca a **biblioteca local** (arquivos de áudio no PC) com a experiência dos streamings (Spotify, Apple Music). Uso pessoal por **2 pessoas** (um iPhone e um Android, além do PC), com a intenção de virar open source.

## Escopo
- **Entra (MVP):**
  - **Scanner da biblioteca:** lê a pasta raiz, extrai as tags (título, artista, álbum, ano, gênero, faixa, disco, duração, formato, bitrate) e as capas (embutida ou `folder.jpg`, em miniaturas). Na segunda leitura, processa só os arquivos novos ou alterados (pela data de modificação).
  - **Streaming com HTTP Range:** o avanço na barra de progresso precisa funcionar.
  - **Navegação:** Artistas → Álbuns → Músicas, com página de álbum e de artista.
  - **Player:** fila, play/pause, anterior/próxima, avanço, aleatório, repetir, mini player e tela "Agora tocando". Controles na tela de bloqueio via Media Session API.
  - **Busca tolerante a erro de digitação e a acentos**, em músicas, artistas e álbuns.
  - **Favoritos** e **playlists manuais**.
  - **2 perfis** com login.
  - **Histórico de reprodução** gravado desde o dia 1 (é a base da recomendação futura).
  - **PWA instalável.**
- **Não entra (por agora):**
  - Rádio infinita e recomendação.
  - Playlists inteligentes por regras.
  - Cores dinâmicas tiradas da capa.
  - Embeddings e busca semântica.
  - Letras, crossfade e gapless.
  - Retrospectiva estilo "Wrapped".
  - Armazenamento na nuvem e conversão de formato.
  - Vários artistas por faixa: no MVP, cada faixa tem um artista principal.

## Stack e decisões
| Decisão | Escolha | Por quê |
|---|---|---|
| Arquitetura | Servidor + cliente web (PWA) | O iPhone/Safari não lê pastas locais, e assim o histórico fica unificado entre os aparelhos |
| Onde roda (MVP) | PC com a biblioteca. Acesso de fora via Tailscale | O PC precisa estar ligado. A migração para uma VM (Oracle Cloud) fica para depois |
| Repositório | Monorepo: `apps/api`, `apps/web`, `docker-compose.yml` na raiz | Um lugar só; o mesmo compose roda no PC e na nuvem |
| Back-end | Spring Boot 4 (estável mais recente) + Java 21, monólito modular | É a stack dominada pelo autor e já suporta Range |
| Banco | PostgreSQL + `pg_trgm` + `unaccent` | Busca que tolera erro e acento ("joao" encontra "João"). O `pgvector` entra no futuro |
| Front | React + Vite + TypeScript + Tailwind v4 | Ecossistema amplo |
| Estado do player | Zustand | Simples, e o progresso não renderiza a tela inteira |
| Dados da API | TanStack Query | Cache e recarga automáticos |
| PWA | vite-plugin-pwa | App instalável no celular |
| Áudio | Elemento `<audio>` nativo | É o mais confiável para tocar em segundo plano no iOS |
| Autenticação | Sessão por cookie httpOnly (Spring Security) | O `<audio src>` não envia o header Authorization, então JWT no header não funciona |
| Caminho dos arquivos | Caminho relativo à pasta raiz (configurável) | Migrar para a nuvem vira só uma troca de configuração |
| ML (futuro) | Serviço Python separado | Só entra com os embeddings |

## Alternativas descartadas
- **PWA puro com File System Access API**: o Safari e o Firefox não suportam.
- **Cliente em cima do Navidrome/Subsonic**: prenderia o projeto ao modelo de dados dele.
- **Angular**: trocado por React para facilitar.
- **SQLite**: o Postgres oferece busca trigram e vetores sem gambiarra.
- **JWT no header**: incompatível com `<audio src>`.
- **Hospedagem compartilhada**: não roda um servidor ligado o tempo todo.

## Design (mistura das 3 direções prototipadas)
Os protótipos estão no canvas "Watersong — protótipos do MVP" (claude.ai). Os elementos de cada direção:

- **Desktop (direção A, "Noturno")**
  - Fundo escuro (`#000` / painéis `#121418`).
  - Barra lateral com "Início", "Buscar" e "Sua biblioteca" (chips Playlists/Álbuns/Artistas e lista com miniaturas).
  - Barra do player fixa embaixo.
- **Celular, navegação e início (direção C, "Maré")**
  - Barra de abas (Início · Buscar · Biblioteca) e mini player flutuante acima dela.
  - Saudação, campo de busca, card de destaque, "Tocados recentemente" (grade de 3) e seção de playlists.
- **Agora tocando (direção B, "Vidro")**
  - Fundo em degradê de um tom escuro (fixo no MVP; a cor tirada da capa fica para depois).
  - Capa grande e controles amplos.
  - Selo de formato/qualidade (ex.: "FLAC · 24 bit").
  - Ações inferiores: Letra, Fila.
- **Marca**
  - Nome **Watersong**.
  - Logo: círculo na cor de destaque com duas ondas.
  - Cor de destaque: água `#34d1bf`.
- **Regras gerais**
  - Alvos de toque ≥ 44px.
  - Contraste de texto ≥ 4.5:1.
  - Botões só com ícone levam `aria-label`.

## Modelo de dados / API
**Tabelas**
- `users`: id, username, password_hash, display_name
- `artists`: id, name, sort_name, name_normalized
- `albums`: id, title, album_artist_id, year, cover_path
- `tracks`: id, title, album_id, artist_id, track_no, disc_no, duration_ms, genre, year, rel_path (único), file_size, mtime, format, bitrate, sample_rate, bit_depth
- `plays`: id, user_id, track_id, started_at, played_ms, source (`album` | `playlist` | `search` | `artist` | `queue`)
- `favorites`: user_id, track_id, created_at
- `playlists`: id, owner_id, name, created_at
- `playlist_tracks`: playlist_id, track_id, position

**Módulos do back-end** (pacote por módulo; um módulo não acessa o repositório de outro)
- `library`: scanner, tags, capas
- `catalog`: navegação e busca
- `streaming`: Range
- `playback`: plays
- `playlists`: favoritos e playlists
- `users`: login

**Endpoints mínimos**
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`
- `POST /api/library/scan`, `GET /api/library/scan/status`
- `GET /api/artists`, `GET /api/artists/{id}`, `GET /api/albums`, `GET /api/albums/{id}`, `GET /api/tracks`
- `GET /api/search?q=`
- `GET /api/stream/{trackId}` (Range), `GET /api/covers/{albumId}?size=`
- `POST /api/plays`, `GET /api/plays/recent`
- `PUT/DELETE /api/favorites/{trackId}`, `GET /api/favorites`
- `GET/POST /api/playlists`, `GET/PATCH/DELETE /api/playlists/{id}`, `POST /api/playlists/{id}/tracks`, `DELETE /api/playlists/{id}/tracks/{position}`

## Tarefas (em ordem)
- [x] 1. Esqueleto do monorepo: `apps/api`, `apps/web`, `docker-compose.yml` com Postgres, migrações (Flyway) com as tabelas acima e as extensões `pg_trgm` e `unaccent`.
- [x] 2. **Teste do iOS primeiro:** endpoint de stream com Range + página mínima com `<audio>` e Media Session. Validar no iPhone, como PWA instalado, que a música continua com a tela bloqueada e que os controles da tela de bloqueio funcionam. Se falhar, parar e registrar. *(Código pronto. Como o app completo já existe, a validação no iPhone é feita direto nele, pelo passo a passo do README. Validado pelo Francisco no iPhone em 2026-12-16; o zoom ao tocar na tela foi removido em seguida.)*
- [x] 3. Módulo `users`: 2 usuários criados por configuração/seed, login por sessão com cookie httpOnly e todas as rotas `/api/**` protegidas (inclusive o stream).
- [x] 4. Módulo `library`: scanner da pasta raiz, leitura incremental, tags e capas com miniaturas em cache.
- [x] 5. Módulo `catalog`: endpoints de navegação e busca (trigram + unaccent).
- [x] 6. Módulos `playback` (gravar plays com `played_ms` e `source`) e `playlists` (favoritos e playlists).
- [x] 7. Web, estrutura base: layout responsivo (barra lateral no desktop, abas no celular), player com Zustand e `<audio>`, mini player, barra do player no desktop e login.
- [x] 8. Web, telas: Início, Busca, Biblioteca, Álbum, Artista, Playlist e Agora tocando.
- [x] 9. PWA (manifest, ícones e service worker) e Media Session completa. *(Aprovada pelo QA, com BUG-004 corrigido e verificado.)*
- [x] 10. `docker compose up` sobe api + web + db. README com o passo a passo (pasta raiz, usuários, Tailscale).

## Critérios de pronto
- O scan de uma pasta de teste (MP3 + FLAC) popula artistas, álbuns, faixas e capas. Um segundo scan sem mudanças não reprocessa nada.
- A busca encontra "João" com "joao" e "Coreteza" encontra "Correnteza".
- Arrastar a barra de progresso funciona (resposta 206 com Content-Range).
- No iPhone (PWA), a música continua com a tela bloqueada e os controles da tela de bloqueio funcionam.
- Dois usuários têm favoritos, playlists e histórico separados. Cada reprodução gera um registro em `plays` com `played_ms`.
- Sem login, `/api/stream/*` retorna 401.
- Testes do back-end passando (scanner, busca, Range, auth). `docker compose up` sobe tudo do zero.

## Contrato da API
Rotas, JSON e códigos de erro: [`docs/api-contract.md`](api-contract.md) (hoje na v2). Referência visual: [`docs/prototipo.html`](prototipo.html).

## Decisões tomadas (antes dúvidas)
- **Tema:** escuro por padrão, com alternância para claro.
- **Fonte:** Figtree.
- **Card de destaque do início no MVP:** "Continuar ouvindo" (última faixa tocada). A Rádio entra na v0.2.
- **HTTPS no celular:** `tailscale serve` (certificado da própria tailnet).
- **Sessão:** 30 dias, persistida no Postgres (Spring Session JDBC), para não deslogar quando o PC reinicia.

## Dúvidas em aberto
- **Regra de "pulou":** limite de tempo (ex.: < 30 s) para classificar um play como skip na v0.2.
- **Tamanho e formato predominante da biblioteca:** ainda não medidos (influenciam a migração para a nuvem).
- **Arquivos apagados do disco:** no MVP ficam no banco (o stream dá 404). Remover ou esconder depois do MVP, cuidando de plays e favoritos que apontam para eles.
