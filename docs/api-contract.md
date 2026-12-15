# Watersong — Contrato da API (v1, MVP)

Fonte da verdade entre `apps/api` e `apps/web`. Front e back trabalham em paralelo a partir daqui.
**Mudou algo?** Avise o Tech Lead antes; ele atualiza este arquivo em `main` e avisa os dois lados.
Endpoints fora do `SPEC.md` não entram no MVP.

## 1. Regras gerais

| Item | Regra |
|---|---|
| Base | Tudo sob `/api`. Front e API na **mesma origem** (Vite proxy no dev, nginx no compose). Sem CORS. |
| Formato | JSON UTF-8, `camelCase`. Datas em ISO-8601 UTC (`2026-12-15T21:40:00Z`). Durações em **ms** (`durationMs`, `playedMs`). |
| Autenticação | Sessão Spring Security em cookie `httpOnly`, `SameSite=Lax`, `Secure` quando atrás de HTTPS. Sessão de **30 dias**, persistida no Postgres (Spring Session JDBC, tabelas via migração Flyway) para sobreviver a reinício do PC. |
| Rotas abertas | Só `POST /api/auth/login`. Todo o resto de `/api/**` (inclusive stream e capas) exige sessão. |
| Sem sessão | `401` com corpo de erro (nunca redirect 302 para página de login). |
| CSRF | Desligado (uso pessoal, cookie `SameSite=Lax`, mutações só com `Content-Type: application/json`, exceto as sem corpo). |
| Recurso de outro usuário | `404` (não revela que existe). |
| Paginação | `?page=0&size=50` (page começa em 0; `size` acima de 200 vira 200; `page < 0` ou `size < 1` → 400). Resposta paginada: `{ "items": [...], "page": 0, "size": 50, "total": 123 }`. |
| IDs | `number` (bigint). |

### Formato de erro (ProblemDetail, RFC 9457)
```json
{ "type": "about:blank", "title": "Not Found", "status": 404, "detail": "Álbum 42 não existe", "instance": "/api/albums/42" }
```
`400` de validação acrescenta `"errors": { "name": "não pode ser vazio" }`.

| Código | Quando |
|---|---|
| 400 | Corpo/parâmetro inválido |
| 401 | Sem sessão, ou login errado |
| 404 | Não existe ou é de outro usuário |
| 409 | Conflito de estado (ver cada rota) |
| 416 | Range inválido no stream |

## 2. Objetos compartilhados

**UserDto**
```json
{ "id": 1, "username": "francisco", "displayName": "Francisco" }
```

**ArtistRef / AlbumRef** (referências curtas dentro de outros objetos)
```json
{ "id": 7, "name": "Djavan" }
{ "id": 12, "title": "Luz" }
```

**TrackDto**
```json
{
  "id": 301,
  "title": "Açaí",
  "artist": { "id": 7, "name": "Djavan" },
  "album": { "id": 12, "title": "Luz" },
  "trackNo": 2, "discNo": 1,
  "durationMs": 245000,
  "genre": "MPB", "year": 1982,
  "format": "flac", "bitrate": 1010, "sampleRate": 44100, "bitDepth": 16,
  "coverUrl": "/api/covers/12",
  "streamUrl": "/api/stream/301",
  "favorite": true
}
```
- `bitrate` em kbps, lido do cabeçalho (preenchido também em FLAC); `sampleRate` em Hz; `bitDepth` é `null` em formatos com perda (MP3).
- `durationMs` vem do cabeçalho do arquivo (pode diferir alguns ms do nominal).
- `coverUrl` é `null` se o álbum não tem capa. O front acrescenta `?size=`.
- `favorite` é do **usuário logado**.
- Selo de qualidade no "Agora tocando": o front monta (`FLAC · 24 bit`, `MP3 · 320 kbps`).

**AlbumSummaryDto**
```json
{
  "id": 12, "title": "Luz",
  "artist": { "id": 7, "name": "Djavan" },
  "year": 1982, "trackCount": 10, "durationMs": 2580000,
  "coverUrl": "/api/covers/12"
}
```

**ArtistSummaryDto**
```json
{ "id": 7, "name": "Djavan", "albumCount": 3, "trackCount": 34, "coverUrl": "/api/covers/12" }
```
`coverUrl` do artista = capa do álbum mais recente dele (não há foto de artista no MVP).

**PlaylistSummaryDto**
```json
{
  "id": 5, "name": "Domingo", "createdAt": "2026-12-15T21:40:00Z",
  "trackCount": 8, "durationMs": 1960000,
  "coverUrls": ["/api/covers/12", "/api/covers/3"]
}
```
`coverUrls`: até 4 capas distintas, na ordem da playlist (para o mosaico).

## 3. Endpoints

### 3.1 Auth (`users`)

#### `POST /api/auth/login`
```json
{ "username": "francisco", "password": "••••" }
```
- `200` → `UserDto` + `Set-Cookie` da sessão.
- `401` → usuário ou senha errados (mesma mensagem para os dois).
- `400` → campo vazio.

#### `POST /api/auth/logout`
- `204`. Invalida a sessão e apaga o cookie. Sem sessão também dá `204`.

#### `GET /api/me`
- `200` → `UserDto`. `401` sem sessão. O front usa para decidir entre tela de login e app.

**Usuários**: 2 perfis criados no boot a partir da configuração (upsert por `username`, senha com BCrypt). Variáveis:
`WATERSONG_USERS_0_USERNAME`, `WATERSONG_USERS_0_PASSWORD`, `WATERSONG_USERS_0_DISPLAY_NAME` e o mesmo com `_1_`.
Senha nunca vai para o repositório: só no `.env`.

### 3.2 Biblioteca (`library`)

#### `POST /api/library/scan`
Sem corpo. Dispara o scan em segundo plano.
- `202` → `ScanStatusDto` com `state: "running"`.
- Se já está rodando: `202` com o status atual (não inicia outro).

#### `GET /api/library/scan/status`
`200` → **ScanStatusDto**
```json
{
  "state": "idle",
  "startedAt": "2026-12-15T21:40:00Z",
  "finishedAt": "2026-12-15T21:41:12Z",
  "filesSeen": 939,
  "filesProcessed": 12,
  "filesSkipped": 927,
  "errors": 0,
  "lastError": null
}
```
- `state`: `idle` (nunca rodou ou terminou) · `running` · `failed`.
- `filesProcessed` = novos ou alterados (mtime ou tamanho mudou). `filesSkipped` = sem mudança. Segundo scan sem mudanças: `filesProcessed: 0`.
- Erro em um arquivo (tag corrompida) conta em `errors` e não para o scan.
- Formatos lidos: `mp3`, `flac`, `m4a`, `ogg`, `opus`, `wav`.
- Capa: embutida primeiro; senão `folder.jpg`/`cover.jpg`/`front.jpg` (sem diferenciar maiúsculas) na pasta do arquivo.
- Artista da faixa = tag `ARTIST` (primeiro valor). Artista do álbum = `ALBUMARTIST`, senão `ARTIST`. Sem tag: `"Artista desconhecido"` / `"Álbum desconhecido"`. Título sem tag = nome do arquivo sem extensão.
- Arquivos apagados do disco **não** são removidos do banco no MVP (ver Dúvidas no SPEC).

### 3.3 Catálogo (`catalog`)

#### `GET /api/artists?page=0&size=50`
`200` → paginado de `ArtistSummaryDto`, ordem por `sort_name`.

#### `GET /api/artists/{id}`
`200`:
```json
{
  "id": 7, "name": "Djavan", "albumCount": 3, "trackCount": 34, "coverUrl": "/api/covers/12",
  "albums": [ /* AlbumSummaryDto, por ano desc */ ],
  "tracks": [ /* TrackDto, todas as faixas em que é o artista, por ano desc, disco, faixa */ ]
}
```
`404` se não existe.

#### `GET /api/albums?page=0&size=50&sort=title`
- `sort`: `title` (padrão) · `year` (desc) · `recent` (adicionados por último, pela maior `mtime` das faixas).
- `200` → paginado de `AlbumSummaryDto`.

#### `GET /api/albums/{id}`
`200` → `AlbumSummaryDto` + `"tracks": [TrackDto]` em ordem de disco e faixa. `404` se não existe.

#### `GET /api/tracks?page=0&size=50&sort=title`
- `sort`: `title` (padrão) · `artist` · `recent`.
- `200` → paginado de `TrackDto`.

#### `GET /api/search?q=coreteza&limit=10`
`200`:
```json
{ "artists": [ArtistSummaryDto], "albums": [AlbumSummaryDto], "tracks": [TrackDto] }
```
- Tolera acento e caixa (`ws_normalize`) e erro de digitação (`pg_trgm`). Critérios de aceite: `joao` acha `João`; `Coreteza` acha `Correnteza`.
- Prefixo também casa (`dja` acha `Djavan`), para busca enquanto digita.
- Onde cada grupo procura:
  - `artists`: nome do artista.
  - `albums`: título do álbum **ou** nome do artista do álbum (`iron maiden` traz os álbuns do Iron Maiden).
  - `tracks`: título da faixa, **ou** nome do artista da faixa, **ou** título do álbum dela (`iron maiden` traz as faixas do Iron Maiden).
- Ordem por relevância. Casar pelo título vale mais que casar pelo artista ou pelo álbum; dentro do mesmo artista, ordem do álbum (disco, faixa). `limit` por grupo: padrão 10, máx. 50.
- `q` vazio ou só espaços: `200` com as três listas vazias.

### 3.4 Streaming e capas

#### `GET /api/stream/{trackId}`
- Sem `Range`: `200`, arquivo inteiro, `Accept-Ranges: bytes`.
- `Range: bytes=a-b`: `206` + `Content-Range: bytes a-b/total`.
- Range fora do arquivo: `416`. Faixa inexistente ou arquivo sumido: `404`. Sem sessão: `401`.
- `Content-Type` pelo formato (`audio/mpeg`, `audio/flac`, `audio/mp4`, `audio/ogg`, `audio/wav`).
- Já implementado (tarefa 2); falta só a proteção por sessão.

#### `GET /api/covers/{albumId}?size=300`
- `size` ∈ `96`, `300`, `600` (padrão `300`); outro valor → `400`.
- `200` `image/jpeg`, miniatura quadrada gerada uma vez e guardada em cache em disco (`WATERSONG_COVER_CACHE`, padrão `./cache/covers`).
- `Cache-Control: private, max-age=604800` + `ETag`. `404` se o álbum não tem capa.

### 3.5 Histórico (`playback`)

#### `POST /api/plays`
O front envia **um registro por reprodução**, quando ela termina: fim da faixa, troca de faixa, ou `pagehide` (via `navigator.sendBeacon`, que leva o cookie).
```json
{ "trackId": 301, "source": "album", "startedAt": "2026-12-15T21:40:00Z", "playedMs": 183000 }
```
- `source` ∈ `album` · `playlist` · `search` · `artist` · `queue`. Favoritos tocam como `playlist`; Início e "Tocados recentemente" como `queue`.
- `playedMs` = tempo realmente ouvido (soma dos trechos tocando; avanço na barra não conta). Pode ser `0`.
- `startedAt` opcional (padrão: agora − `playedMs`).
- `201` → `{ "id": 9001 }`. `400` se `source` inválido ou `playedMs < 0`. `404` se a faixa não existe.
- O usuário vem da sessão, nunca do corpo.

#### `GET /api/plays/recent?limit=20`
`200` → reproduções do usuário logado, uma por faixa (a mais recente), da mais nova para a mais velha. `limit` máx. 100.
```json
[ { "playedAt": "2026-12-15T21:40:00Z", "source": "album", "track": { /* TrackDto */ } } ]
```

### 3.6 Favoritos e playlists (`playlists`)

#### `PUT /api/favorites/{trackId}` · `DELETE /api/favorites/{trackId}`
- `204`, idempotentes (favoritar duas vezes não dá erro). `404` se a faixa não existe.

#### `GET /api/favorites`
`200` → mais novo primeiro:
```json
[ { "addedAt": "2026-12-15T21:40:00Z", "track": { /* TrackDto */ } } ]
```

#### `GET /api/playlists`
`200` → `[PlaylistSummaryDto]` do usuário logado, mais nova primeiro.

#### `POST /api/playlists`
```json
{ "name": "Domingo" }
```
`201` → `PlaylistSummaryDto` + header `Location`. `400` se nome vazio ou > 100 caracteres (após `trim`).

#### `GET /api/playlists/{id}`
`200` → `PlaylistSummaryDto` + `"tracks"`:
```json
"tracks": [ { "position": 0, "track": { /* TrackDto */ } } ]
```

#### `PATCH /api/playlists/{id}`
```json
{ "name": "Domingo à tarde" }
```
`200` → `PlaylistSummaryDto`. Mesma validação do POST.

#### `DELETE /api/playlists/{id}`
`204`.

#### `POST /api/playlists/{id}/tracks`
```json
{ "trackIds": [301, 302] }
```
Acrescenta no fim, na ordem enviada (repetir faixa é permitido). `200` → playlist completa (mesmo corpo do GET). `400` lista vazia; `404` playlist ou alguma faixa não existe.

#### `DELETE /api/playlists/{id}/tracks/{position}`
`204`. As posições seguintes descem uma (posições sempre `0..n-1` contínuas). `404` se a posição não existe.

## 4. Configuração (variáveis de ambiente)

| Variável | Padrão | Uso |
|---|---|---|
| `WATERSONG_LIBRARY_ROOT` | `./biblioteca` | Pasta raiz das músicas (no compose: `/music`, montada só leitura) |
| `WATERSONG_COVER_CACHE` | `./cache/covers` | Miniaturas das capas |
| `WATERSONG_USERS_{0,1}_USERNAME` / `_PASSWORD` / `_DISPLAY_NAME` | — | Os 2 perfis |
| `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD` | ver `application.yml` | Postgres |
| `WATERSONG_SECURE_COOKIE` | `false` | `true` atrás de HTTPS (Tailscale) |

## 5. Fora do MVP (não implementar)
Reordenar faixas da playlist, editar tags, foto de artista, rádio, recomendação, letras, apagar faixas sumidas do disco, CORS, refresh de token, registro de usuários pela tela.
