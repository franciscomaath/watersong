# Watersong — Contrato da API (v2: app Windows + hub)

Fonte da verdade entre `apps/api` (app Windows), `apps/web` e `apps/hub`. Front, back e QA trabalham em paralelo a partir daqui.
**Mudou algo?** Avise o Tech Lead antes; ele atualiza este arquivo em `main` e avisa os lados envolvidos.
Endpoints fora do `SPEC.md` não entram. O contrato do MVP está no histórico do git (e resumido em `docs/spec-mvp.md`).

**Resumo do que mudou em relação ao MVP**
- Banco local SQLite; o app serve o próprio front (`apps/web` buildado) e escuta só em `127.0.0.1`.
- Novas rotas: Configurações (`/api/settings/**`), primeira execução (`/api/setup/**`) e sincronização (`/api/sync/**`).
- `/api/settings/**` e `/api/setup/**` são **só locais** (403 pelo Tailscale).
- `TrackDto` ganha `trackKey`. Favoritos, playlists e plays passam a ser **por `trackKey`** e trazem uma cópia de título/artista; item sem arquivo neste aparelho vem com `available: false` e `track: null`.
- Login por **seletor de perfil** (`/api/auth/profiles`, `/api/auth/select`) no PC e no celular. Sem senha: cada perfil tem um **PIN opcional de 4 dígitos**, pedido só no acesso remoto (decisão de 2026-12-20, §3.1).
- Importação única dos dados do MVP: `POST /api/settings/import/mvp`.
- IDs de usuário, playlist, item de playlist e play viram **UUID (string)**. IDs do catálogo (faixa, álbum, artista, pasta) continuam `number`.
- Favoritos usam `trackKey` na URL. Itens de playlist são removidos e movidos pelo `itemId`; `position` virou texto (índice fracionário).

## 1. Regras gerais

| Item | Regra |
|---|---|
| Base | Tudo sob `/api`. Front e API na **mesma origem**: no app, o próprio jar serve o build do `apps/web` em `/`; no dev, o proxy do Vite. Sem CORS. Rotas do front (SPA) que não são `/api/**` nem arquivo estático devolvem o `index.html`. |
| Rede | O app escuta **só em `127.0.0.1`**, porta `8090` por padrão (configurável). O celular chega via `tailscale serve`. |
| Formato | JSON UTF-8, `camelCase`. Datas em ISO-8601 UTC (`2026-12-15T21:40:00Z`). Durações em **ms** (`durationMs`, `playedMs`). |
| Autenticação | Sessão Spring Security em cookie `httpOnly`, `SameSite=Lax`, `Secure` quando atrás de HTTPS. Sessão de **30 dias**, persistida no **SQLite** (Spring Session JDBC, tabelas via Flyway). |
| Rotas abertas | `GET /api/auth/profiles` e `POST /api/auth/select` (seletor de perfil, §3.1, local e remoto); e, **só enquanto a primeira execução não terminou** e **só localmente**, `GET /api/setup/state`, `POST /api/setup` e `POST /api/settings/roots/pick`. `GET /api/setup/state` continua aberto (local) depois disso. Todo o resto de `/api/**` (inclusive stream e capas) exige sessão. |
| Sem sessão | `401` com corpo de erro (nunca redirect 302). |
| Rotas só locais | Ver §1.1. Fora das condições: `403`. |
| CSRF | Desligado (uso pessoal, cookie `SameSite=Lax`, mutações só com `Content-Type: application/json`, exceto as sem corpo). |
| Recurso de outro usuário | `404` (não revela que existe). |
| Paginação | `?page=0&size=50` (page começa em 0; `size` acima de 200 vira 200; `page < 0` ou `size < 1` → 400). Resposta: `{ "items": [...], "page": 0, "size": 50, "total": 123 }`. |
| IDs | Catálogo (`track`, `album`, `artist`, `root`): `number`. Usuário, playlist, item de playlist, favorito e play: `string` (UUID v7, gerado no aparelho). |
| `trackKey` | `string`, 40 caracteres hex minúsculos (SHA-1). Regra de cálculo no `SPEC.md` (Modelo de dados). |

### 1.1 Rotas só locais (`/api/settings/**`, `/api/setup/**`)
A mesma regra decide se um `POST /api/auth/select` é **local** (sem PIN) ou **remoto** (PIN, se o perfil tiver).
Aceitas **somente** quando as duas condições valem:
1. O cabeçalho `Host` é `localhost` ou `127.0.0.1` (com ou sem porta);
2. a requisição **não** tem nenhum destes cabeçalhos: `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Forwarded-Port`, `X-Real-IP`, `Via`, `Forwarded`, nem qualquer cabeçalho que comece com `Tailscale-` (sem diferenciar maiúsculas).

Senão: `403` com ProblemDetail (`"detail": "Disponível só no próprio computador"`).
Olhar o IP de origem **não** basta: o `tailscale serve` também chega por `127.0.0.1`.
O guarda roda **antes** da autenticação (um acesso remoto sem sessão recebe `403`, não `401`).

### Formato de erro (ProblemDetail, RFC 9457)
```json
{ "type": "about:blank", "title": "Not Found", "status": 404, "detail": "Álbum 42 não existe", "instance": "/api/albums/42" }
```
`400` de validação acrescenta `"errors": { "name": "não pode ser vazio" }`.

| Código | Quando |
|---|---|
| 400 | Corpo/parâmetro inválido |
| 401 | Sem sessão, ou login errado |
| 403 | Rota só local acessada de fora (§1.1) |
| 404 | Não existe, é de outro usuário, ou a faixa está numa pasta offline/removida |
| 409 | Conflito de estado (ver cada rota) |
| 429 | PIN errado demais (§3.1), com `Retry-After` em segundos |
| 416 | Range inválido no stream |
| 502 | Hub inacessível (só em `/api/sync/connect`) |

## 2. Objetos compartilhados

**UserDto**
```json
{ "id": "01940f3a-7c2e-7b4d-9a51-2f6c0e8d1a22", "username": "francisco", "displayName": "Francisco", "localAccess": true }
```
- `id` é UUID; depois de conectar ao hub, é o mesmo id do hub.
- `localAccess`: `true` quando a requisição passa no guarda de §1.1. O front usa para mostrar ou esconder Configurações.

**ArtistRef / AlbumRef**
```json
{ "id": 7, "name": "Djavan" }
{ "id": 12, "title": "Luz" }
```

**TrackDto**
```json
{
  "id": 301,
  "trackKey": "3f2a9c0e5b7d4a1c8e6f0b2d4c6a8e0f1b3d5c7a",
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
- Mesmas regras do MVP para `bitrate` (kbps), `sampleRate` (Hz), `bitDepth` (`null` com perda), `coverUrl` (`null` sem capa; front acrescenta `?size=`), selo de qualidade montado pelo front.
- `favorite` é do **usuário logado**, pela `trackKey`.
- Só aparecem faixas de pastas **online** e habilitadas.

**TrackSnapshot** (cópia guardada em favoritos, itens de playlist e plays, para mostrar o item mesmo sem o arquivo)
```json
{ "trackKey": "3f2a…5c7a", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000 }
```
`albumTitle` e `durationMs` podem ser `null` em itens de playlist e plays vindos de outro aparelho.

**Resolução da chave neste aparelho.** Quando um item referencia uma `trackKey`:
- `available: true` e `track: TrackDto` se existe faixa local (pasta online) com essa chave. Se houver mais de uma, vale a de **duração mais próxima** de `durationMs` da cópia (empate: menor `id`).
- `available: false` e `track: null` caso contrário. O front mostra "não está neste aparelho" com os dados da cópia e não deixa tocar.

**AlbumSummaryDto**, **ArtistSummaryDto**: iguais ao MVP.

**PlaylistSummaryDto**
```json
{
  "id": "01940f3b-1a2b-7c3d-8e4f-5a6b7c8d9e0f", "name": "Domingo", "createdAt": "2026-12-15T21:40:00Z",
  "updatedAt": "2026-12-15T21:45:00Z",
  "trackCount": 8, "availableCount": 7, "durationMs": 1960000,
  "coverUrls": ["/api/covers/12", "/api/covers/3"]
}
```
- `trackCount` conta todos os itens; `availableCount` só os disponíveis neste aparelho; `durationMs` soma as cópias.
- `coverUrls`: até 4 capas distintas dos itens disponíveis, na ordem da playlist.

**RootDto** (pasta de música)
```json
{
  "id": 1, "path": "D:\\Musicas", "label": "Músicas do HD",
  "enabled": true, "status": "online",
  "lastScanAt": "2026-12-16T18:00:00Z", "trackCount": 939
}
```
- `status`: `online` · `offline` (pasta inacessível, ex.: HD desconectado; as faixas ficam escondidas, não apagadas).
- `path` é absoluto e só existe aqui (e só é exposto em rotas locais).

**ScanStatusDto**
```json
{
  "state": "running",
  "rootId": 1,
  "startedAt": "2026-12-15T21:40:00Z",
  "finishedAt": null,
  "filesSeen": 939,
  "filesProcessed": 12,
  "filesSkipped": 927,
  "filesRemoved": 0,
  "errors": 0,
  "lastError": null
}
```
- `state`: `idle` · `running` · `failed`. `rootId`: pasta em leitura agora (`null` fora de leitura).
- `filesProcessed` = novos ou alterados (mtime ou tamanho). Segundo scan sem mudanças: `filesProcessed: 0`.
- `filesRemoved` = arquivos que sumiram de uma pasta **online** e saíram do catálogo.
- Um scan só por vez no app inteiro; pedir outro enquanto roda devolve o status atual.

## 3. Endpoints do app

### 3.1 Auth (`users`)

**Decisão do Francisco (2026-12-20): sem senha. Cada perfil tem um PIN opcional de 4 dígitos.**
- No próprio PC (local, §1.1): seletor de perfil, **nunca** pede PIN.
- No celular (remoto, Tailscale): o mesmo seletor; pede o PIN só se o perfil tiver um. Perfil sem PIN entra direto (qualquer aparelho da sua rede Tailscale).
- `POST /api/auth/login` (usuário + senha) **saiu**. A senha do **hub** (§3.9, `/api/sync/connect`) não muda: é outra conta, no servidor.

#### `GET /api/auth/profiles`
Sem sessão, local e remoto. `200` →
```json
[ { "id": "01940f3a-…", "username": "francisco", "displayName": "Francisco", "hasPin": true } ]
```
Ordem de criação.
O front, ao abrir: `GET /api/setup/state` → `200` e `completed: true` → seletor "Quem está ouvindo?" (local, sem PIN); `403` → é remoto → o mesmo seletor, pedindo PIN nos perfis com `hasPin`.

#### `POST /api/auth/select`
Sem sessão.
```json
{ "userId": "01940f3a-…", "pin": "1234" }
```
- `pin`: ignorado no acesso local; no remoto, obrigatório se o perfil tem PIN (exatamente 4 dígitos `0-9`).
- `200` → `UserDto` + cookie (mesma sessão de 30 dias). `404` perfil inexistente. `400` corpo inválido.
- `401` PIN ausente ou errado (`"detail": "PIN incorreto"`).
- `429` depois de **5 PINs errados seguidos** no mesmo perfil: bloqueia o remoto desse perfil por **5 minutos** (`Retry-After`). Acerto zera a contagem. O local nunca é bloqueado.
"Trocar de perfil" = `POST /api/auth/logout` e volta ao seletor.

#### `POST /api/auth/logout` · `GET /api/me`
Iguais ao MVP (`GET /api/me` agora devolve `localAccess`).

**Perfis**: criados na primeira execução (§3.8). Para dev e testes, as variáveis `WATERSONG_USERS_{0,1}_USERNAME/_DISPLAY_NAME` e `_PIN` (opcional, 4 dígitos) continuam aceitas como seed (upsert por `username`); se houver seed, a primeira execução já conta como concluída.

### 3.2 Biblioteca (`library`)

#### `POST /api/library/scan`
Sem corpo. Lê **todas** as pastas habilitadas, uma por vez. `202` → `ScanStatusDto`.

#### `GET /api/library/scan/status`
`200` → `ScanStatusDto`.

Regras do scanner (iguais ao MVP, salvo o indicado):
- Formatos: `mp3`, `flac`, `m4a`, `ogg`, `opus`, `wav`. Capa: embutida; senão `folder.jpg`/`cover.jpg`/`front.jpg`.
- Artista da faixa = `ARTIST` (primeiro valor); do álbum = `ALBUMARTIST`, senão `ARTIST`. Sem tag: `"Artista desconhecido"` / `"Álbum desconhecido"`; título = nome do arquivo.
- Faixa única por (`rootId`, caminho relativo). Calcula e guarda `trackKey`.
- **Novo:** pasta inacessível no início do scan → `status: offline`, nada é apagado. Ao voltar, `status: online` e as faixas reaparecem **sem reprocessar** os arquivos que não mudaram.
- **Novo:** arquivo que sumiu de pasta online sai do catálogo (favoritos, playlists e plays ficam, pela chave).
- O status online/offline também é verificado ao abrir o app e antes de servir o catálogo (no máximo a cada 30 s por pasta), para esconder um HD desconectado sem esperar um scan.

### 3.3 Catálogo (`catalog`)
Rotas, parâmetros e ordens iguais ao MVP: `GET /api/artists`, `GET /api/artists/{id}`, `GET /api/albums`, `GET /api/albums/{id}`, `GET /api/tracks`.
- Só entram faixas de pastas online e habilitadas. Artista ou álbum sem nenhuma faixa visível não aparece e dá `404` no detalhe.

#### `GET /api/search?q=coreteza&limit=10`
Resposta e regras de onde procurar, relevância, prefixo e `limit` **iguais ao MVP**. Muda só a implementação:
- FTS5 (`unicode61 remove_diacritics 2`, prefixos) + camada de tolerância a erro em Java (distância de edição sobre os candidatos normalizados).
- Critérios de aceite mantidos: `joao` → `João`; `coreteza` → `Correnteza`; `dja` → `Djavan`; `iron maiden` traz álbuns e faixas do Iron Maiden.

### 3.4 Streaming e capas
Iguais ao MVP: `GET /api/stream/{trackId}` (200/206/416, `Accept-Ranges`, `Content-Type` pelo formato) e `GET /api/covers/{albumId}?size=96|300|600`.
- Faixa de pasta offline ou removida → `404`.
- Cache de capas em `WATERSONG_DATA_DIR/covers`.

### 3.5 Histórico (`playback`)

#### `POST /api/plays`
```json
{ "trackId": 301, "source": "album", "startedAt": "2026-12-15T21:40:00Z", "playedMs": 183000 }
```
- O servidor resolve `trackId` → `trackKey` + cópia e grava. Regras de `source`, `playedMs` e `startedAt` iguais ao MVP.
- `201` → `{ "id": "01940f3c-…" }` (UUID). `400` / `404` como no MVP. Só inserção.

#### `GET /api/plays/recent?limit=20`
`200` → uma entrada por `trackKey` (a mais recente), da mais nova para a mais velha, **incluindo plays de outros aparelhos** recebidos pelo sync. `limit` máx. 100.
```json
[ {
  "playedAt": "2026-12-15T21:40:00Z", "source": "album",
  "trackKey": "3f2a…5c7a", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000,
  "available": true, "track": { /* TrackDto ou null */ }
} ]
```

### 3.6 Favoritos e playlists (`playlists`)

#### `PUT /api/favorites/{trackKey}` · `DELETE /api/favorites/{trackKey}`
- `204`, idempotentes.
- `PUT` exige uma faixa local com a chave (para montar a cópia): senão `404`.
- `DELETE` funciona mesmo sem a faixa neste aparelho (é assim que se tira um favorito "não está neste aparelho"). Vira `deleted = true`.
- `400` se a chave não tem 40 hex.

#### `GET /api/favorites`
`200` → mais novo primeiro:
```json
[ {
  "id": "01940f3d-…", "addedAt": "2026-12-15T21:40:00Z",
  "trackKey": "3f2a…5c7a", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000,
  "available": false, "track": null
} ]
```

#### `GET /api/playlists` · `POST /api/playlists` · `PATCH /api/playlists/{id}` · `DELETE /api/playlists/{id}`
Iguais ao MVP, com `id` UUID e `PlaylistSummaryDto` novo. `DELETE` vira `deleted = true` na playlist e nos itens.

#### `GET /api/playlists/{id}`
`200` → `PlaylistSummaryDto` + `"items"`, em ordem crescente de `position`:
```json
"items": [ {
  "id": "01940f3e-…", "position": "a0",
  "trackKey": "3f2a…5c7a", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000,
  "available": true, "track": { /* TrackDto ou null */ }
} ]
```
- `position` é um **índice fracionário** (texto; a ordem é a ordem lexicográfica por bytes). O front nunca calcula `position`: só usa a ordem recebida.

#### `POST /api/playlists/{id}/items`
```json
{ "trackIds": [301, 302] }
```
Acrescenta no fim, na ordem enviada (repetir é permitido). `200` → playlist completa. `400` lista vazia; `404` playlist ou faixa inexistente.

#### `PATCH /api/playlists/{id}/items/{itemId}`
Move um item.
```json
{ "afterItemId": "01940f3e-…", "beforeItemId": null }
```
- Coloca o item entre `afterItemId` e `beforeItemId` (um deles pode ser `null` = início/fim; os dois `null` só em playlist de 1 item). O servidor gera a nova `position`.
- `200` → playlist completa. `404` item/playlist inexistente; `400` se os vizinhos não são consecutivos na ordem atual.

#### `DELETE /api/playlists/{id}/items/{itemId}`
`204`. Vira `deleted = true`; as posições dos outros não mudam. `404` se não existe.

> As rotas antigas `POST /api/playlists/{id}/tracks` e `DELETE /api/playlists/{id}/tracks/{position}` **saem** na v2.

### 3.7 Configurações (`settings`): todas só locais (§1.1) e com sessão

#### `GET /api/settings/roots`
`200` → `[RootDto]`, por `id`.

#### `POST /api/settings/roots/pick`
Abre o **seletor de pasta nativo do Windows** no PC e espera a escolha.
- `200` → `{ "path": "D:\\Musicas" }`. `204` se o usuário cancelou.
- `409` se já há um seletor aberto. `503` se o seletor não pode abrir (ex.: rodando sem área de trabalho, testes).
- **Não** cadastra a pasta: o front chama `POST /api/settings/roots` em seguida.
- Durante a primeira execução, funciona sem sessão.

#### `POST /api/settings/roots`
```json
{ "path": "D:\\Musicas", "label": "Músicas do HD" }
```
- `label` opcional (padrão: nome da pasta). `201` → `RootDto` + `Location`; **dispara o scan** dessa pasta.
- `400`: caminho vazio, relativo, inexistente ou não é pasta.
- `409`: a mesma pasta, uma pasta **dentro** de outra cadastrada, ou que **contém** outra cadastrada (comparação sem diferenciar maiúsculas, após normalizar `\`/`/` e barra final).

#### `DELETE /api/settings/roots/{id}`
`204`. Tira a pasta e as faixas dela do catálogo (favoritos/playlists/plays ficam pela chave). `409` se um scan dessa pasta está rodando. `404` se não existe.

#### `POST /api/settings/roots/{id}/scan`
`202` → `ScanStatusDto` (mesma regra de um scan por vez). `404` se não existe.

#### `GET /api/settings/system`
```json
{ "autostart": false, "port": 8090, "version": "2.0.0", "dataDir": "C:\\Users\\…\\AppData\\Local\\Watersong", "restartRequired": false, "installed": true }
```
- `installed`: `true` no app instalado pelo `.exe`; `false` em dev e testes (o `autostart` usa a implementação falsa).
- `port`: a porta **em uso** agora. Depois de um `PATCH` com outra porta, continua a atual até reiniciar, com `restartRequired: true`.

#### `PATCH /api/settings/system`
```json
{ "autostart": true, "port": 8091 }
```
- Campos opcionais. `autostart` liga/desliga a entrada em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (**só no app instalado**; em dev e testes o back usa uma implementação falsa que não toca no registro).
- `port`: 1024–65535; vale depois de reiniciar o app (`restartRequired: true`). `400` fora da faixa.
- `200` → objeto completo.

#### `PUT /api/settings/profiles/{id}/pin`
```json
{ "pin": "4321" }
```
- Define, troca ou tira (`"pin": null`) o PIN de um perfil. Qualquer perfil logado no PC pode mudar o de qualquer perfil (uso familiar, acesso já é local).
- `204`. `400` PIN que não seja 4 dígitos. `404` perfil inexistente. Zera o bloqueio de PIN desse perfil.
- Nas Configurações, seção "Perfis": cada perfil com "Definir PIN" / "Trocar PIN" / "Tirar PIN".

#### `POST /api/settings/import/mvp`
> **Sem uso** (decisão do Francisco, 2026-12-20: não importar os dados do MVP). A rota e o botão continuam no código e nos testes; não evoluir.

Importa, **uma vez**, favoritos, playlists e histórico exportados do MVP (Postgres) por `scripts/export-mvp.ps1`, que o Francisco roda. O front oferece um botão "Importar dados do MVP" em Configurações e envia o conteúdo do arquivo como corpo.
```json
{
  "format": "watersong-mvp-export", "version": 1, "exportedAt": "2026-12-16T21:00:00Z",
  "users": [ { "username": "francisco", "displayName": "Francisco" } ],
  "favorites": [ { "username": "francisco", "createdAt": "2026-12-15T21:40:00.000Z", "title": "Açaí", "artistName": "Djavan", "albumTitle": "Luz", "durationMs": 245000 } ],
  "playlists": [ { "username": "francisco", "name": "Domingo", "createdAt": "…", "items": [ { "title": "…", "artistName": "…", "albumTitle": "…", "durationMs": 0 } ] } ],
  "plays": [ { "username": "francisco", "startedAt": "…", "playedMs": 183000, "source": "album", "title": "…", "artistName": "…", "albumTitle": "…", "durationMs": 245000 } ]
}
```
- Perfis casados por `username` com os perfis locais; os de `username` sem perfil local são pulados e listados.
- `trackKey` calculada no app a partir de `artistName` + `title` (mesma regra do scanner). Itens de playlist na ordem do array, com `position` fracionária gerada. `updatedAt` = `createdAt` (favoritos/playlists) ou `startedAt` (plays). Tudo entra com `dirty = true` (vai para o hub quando conectar).
- Numa transação. `200` →
```json
{ "imported": { "favorites": 120, "playlists": 6, "playlistItems": 85, "plays": 4210 }, "skippedUsers": [] }
```
- `400` formato/versão inválidos (`format` ≠ `watersong-mvp-export` ou `version` ≠ 1). `409` se já houve uma importação (marca em `app_settings`). Corpo até 50 MB.

### 3.8 Primeira execução (`setup`): só local (§1.1)

#### `GET /api/setup/state`
Sem sessão. `200` →
```json
{ "completed": false, "hasRoots": false, "hasProfiles": false }
```
O front chama isto ao abrir: `403` = acesso remoto (vai para o login); `completed: false` = assistente; `completed: true` = seletor de perfil (ou o app, se já houver sessão).

#### `POST /api/setup`
Sem sessão; só enquanto `completed: false` (senão `409`).
```json
{
  "roots": [ { "path": "D:\\Musicas", "label": null } ],
  "profiles": [
    { "username": "francisco", "displayName": "Francisco", "pin": "1234" },
    { "username": "pai", "displayName": "Pai", "pin": null }
  ]
}
```
- `roots`: 1 ou mais, mesmas validações de `POST /api/settings/roots`. `profiles`: 1 ou 2, `username` único (`[a-z0-9._-]{3,32}`), `pin` opcional (`null`/ausente = sem PIN; senão exatamente 4 dígitos).
- No assistente, o PIN é um campo opcional de 4 dígitos com o texto "Pedido só quando você abrir pelo celular. Deixe vazio para entrar sem PIN."
- Em uma transação: cria pastas e perfis, marca `completed`, **inicia a sessão do primeiro perfil** (cookie) e dispara o scan.
- `202` → `{ "user": UserDto, "scan": ScanStatusDto }`. O assistente mostra o progresso com `GET /api/library/scan/status`.
- `400` com `errors` por campo (ex.: `"roots[0].path"`, `"profiles[1].username"`).

### 3.9 Sincronização no app (`sync`): exige sessão; vale para o **perfil logado**
Na etapa 1 essas rotas existem só como `GET /api/sync/status` com `state: "disabled"`; o resto entra na tarefa 12.

#### `GET /api/sync/status`
```json
{
  "state": "idle",
  "hubUrl": "https://hub.exemplo.com",
  "connected": true,
  "deviceId": "01940f40-…",
  "lastSyncAt": "2026-12-16T18:00:00Z",
  "pending": 3,
  "lastError": null,
  "nextAttemptAt": "2026-12-16T18:05:00Z"
}
```
- `state`: `disabled` (sem hub) · `idle` · `running` · `offline` (sem internet/hub fora; em espera crescente) · `error` (ex.: token revogado → reconectar).
- `pending`: linhas `dirty` do perfil.

#### `POST /api/sync/connect`
```json
{ "hubUrl": "https://hub.exemplo.com", "username": "francisco", "password": "••••" }
```
- Chama `POST /hub/auth/device`, guarda o token em `sync_tokens` (protegido com DPAPI no Windows) e **adota o `userId` do hub** para o perfil local (migrando as linhas dele). Depois dispara um sync.
- `200` → status. `400` URL inválida (exige `https://`, exceto `http://localhost`/`127.0.0.1` para testes). `401` login do hub errado. `429` limite de tentativas do hub. `502` hub inacessível.
- `409` se o usuário do hub já está ligado a **outro** perfil local.

#### `POST /api/sync/now`
`202` → status (se já rodando, devolve o status atual). `409` se o perfil não está conectado.

### 3.10 Descobrir e rádio (`discover`): exige sessão; local e remoto
Etapa 1.5 (decisão do Francisco, 2026-12-20). Só regras simples sobre a biblioteca, sem aprendizado. Só entram faixas visíveis (pastas online e habilitadas).

**Normalização usada nas duas rotas**
- **Gênero:** o campo `genre` da faixa é dividido em `;` e `,` (**não** em `/`: a biblioteca real usa nomes como "Rap/Hip Hop", "Axé/Forró" e "Filmes/Games"; ajuste de 2026-12-20); cada parte sem espaços nas pontas. Agrupa sem diferença de maiúsculas e acentos ("Rock", "rock", "Róck" = um gênero). Nome exibido = a grafia mais comum. Ignora parte vazia e parte só com números ou parênteses (códigos ID3 como `(17)`).
- **Década:** ano da faixa; se não houver, o do álbum. Vale de 1900 até o ano atual + 1; fora disso, sem década. `1987` → `1980`.
- **Pulou:** play com `playedMs` < 30000 **e** < 50% de `durationMs` (sem duração: só o limite de 30 s).

#### `GET /api/discover/home`
`200` →
```json
{
  "date": "2026-12-20",
  "featured": { /* AlbumSummaryDto ou null */ },
  "genres": [ { "name": "MPB", "trackCount": 412, "albums": [ /* AlbumSummaryDto, até 12 */ ] } ],
  "decades": [ { "decade": 1980, "trackCount": 233, "albums": [ /* AlbumSummaryDto, até 12 */ ] } ],
  "rediscover": [ /* AlbumSummaryDto, até 12 */ ]
}
```
- **Semente do dia:** tudo que é sorteado usa uma semente de `userId` + data local do PC (`date`). Mesmo perfil e mesmo dia → mesma resposta (com a biblioteca igual); muda no dia seguinte; perfis diferentes veem sorteios diferentes.
- `featured`: um álbum sorteado, preferindo álbuns com capa e sem play do perfil nos últimos 30 dias. `null` com a biblioteca vazia.
- `genres`: até **8** gêneros com pelo menos **10 faixas**, do maior para o menor `trackCount` (empate: nome). `albums` = álbuns com ao menos uma faixa do gênero, sorteados.
- `decades`: décadas com pelo menos **10 faixas**, da mais antiga para a mais nova. `albums` sorteados como acima. O rótulo ("Anos 80", "2000s") é do front.
- `rediscover`: álbuns sem play do perfil nos últimos 90 dias (inclui nunca tocados), sorteados, sem repetir o `featured`.
- Biblioteca vazia ou sem tags: listas vazias (`[]`), nunca erro.

#### `POST /api/radio/next`
```json
{ "seedTrackKeys": ["3f2a…5c7a"], "excludeTrackKeys": ["…"], "genre": null, "decade": null, "limit": 20 }
```
- `seedTrackKeys`: as últimas faixas tocadas, a mais recente por último (0 a 5). Chaves que não existem neste aparelho são ignoradas.
- `excludeTrackKeys`: fila atual + já tocadas na sessão (até 500). Nunca voltam na resposta.
- `genre` (nome como em `discover/home`, comparado normalizado) e `decade` (ex.: `1980`): filtros opcionais; com filtro, **só** entram faixas que batem.
- `limit`: 1 a 50, padrão 20.
- `200` → `TrackDto[]`, sem faixas repetidas; pode vir com menos que `limit` e vazio (`[]`) quando não sobra nada. `400` se passar dos limites acima ou `decade` não for múltiplo de 10.

Como escolhe (cada chamada sorteia de novo; não é determinístico):
1. Candidatas = faixas visíveis, menos as excluídas, menos as **puladas 2 vezes ou mais pelo perfil nos últimos 30 dias** (essas só voltam se não sobrar outra).
2. Pontos por candidata, comparando com as sementes: mesmo artista **+3**, mesmo gênero **+3**, mesma década **+1**, favorita do perfil **+1**, tocada 3 vezes ou mais (sem pular) nos últimos 90 dias **+0,5**. Base **0,25** para todas. *(Ajuste de 2026-12-20, medido na biblioteca real: com base 1 e gênero +2, só ~15% das sugestões saíam do mesmo gênero.)*
3. Sorteio ponderado pelos pontos.
4. Variedade: no máximo **30%** da resposta do mesmo artista das sementes; **no máximo 3 faixas de qualquer outro artista** por resposta; e **nunca o mesmo artista duas vezes seguidas** (contando a última semente) quando houver outro.
- Sem sementes e sem filtro = "Tocar tudo no aleatório": a biblioteca toda, favoritas com peso 2, mesma regra de variedade.
- Plays tocados a partir da rádio usam `source: "queue"` (§3.5).

## 4. Hub (`apps/hub`)
Servidor separado, na Oracle, atrás do Caddy (HTTPS). Base `/hub`. JSON `camelCase`. Mesmo formato de erro.
Autenticação: `Authorization: Bearer <token>` (exceto `/hub/auth/device`). Token inválido ou revogado → `401`.

#### `POST /hub/auth/device`
```json
{ "username": "francisco", "password": "••••", "deviceName": "PC da sala" }
```
- `200` → `{ "deviceId": "01940f40-…", "userId": "01940f3a-…", "token": "…" }`. O token é aleatório (≥ 32 bytes, base64url); o hub guarda só o hash.
- `401` login errado. `429` depois de 5 falhas em 15 min para o mesmo `username` ou IP (`Retry-After`).
- Usuários do hub criados por configuração (`HUB_USERS_{0,1}_*`), como os perfis do MVP.

#### `POST /hub/sync/push`
```json
{ "changes": [ { "table": "favorites", "row": { /* ver linhas abaixo */ } } ] }
```
- Até 500 mudanças por lote. `200` → `{ "accepted": 3, "versionAfter": 1042 }`.
- Para cada linha: se não existe, insere; se existe, aplica **só se** (`updatedAt`, `deviceId`) for maior que o guardado (comparação lexicográfica). Cada linha gravada ganha um novo `version` (sequência global).
- `plays`: id repetido é ignorado. `accepted` conta todas as linhas válidas, aplicadas ou ignoradas por serem mais velhas (reenvio é seguro).
- `row.userId` diferente do usuário do token → `403`. `table` desconhecida ou linha inválida → `400` e **nada** do lote é gravado.

#### `GET /hub/sync/pull?since=1000&limit=500`
`200` →
```json
{ "changes": [ { "table": "playlists", "version": 1001, "row": { } } ], "nextVersion": 1042, "hasMore": false }
```
- Só linhas do usuário do token com `version > since`, em ordem de `version`. `limit` máx. 500. Inclui as que o próprio aparelho enviou (aplicar é idempotente).
- `nextVersion` = maior `version` devolvido (ou `since` se vazio). O app guarda e repete enquanto `hasMore`.

### 4.1 Linhas sincronizadas
Campos comuns: `id` (UUID v7), `userId`, `updatedAt` (**número**, ms UTC), `deleted` (bool), `deviceId`.
| `table` | Campos próprios |
|---|---|
| `favorites` | `trackKey`, `title`, `artistName`, `albumTitle`, `durationMs`. Único por (`userId`, `trackKey`): favoritar de novo algo já excluído reaproveita o `id` existente quando conhecido; se dois aparelhos criarem ids diferentes para a mesma chave, o hub mantém a linha existente e aplica a regra de conflito sobre ela. |
| `playlists` | `name`, `createdAt` (ms). |
| `playlist_items` | `playlistId`, `trackKey`, `title`, `artistName`, `position` (texto, índice fracionário). |
| `plays` | `trackKey`, `title`, `artistName`, `albumTitle`, `durationMs`, `startedAt` (ms), `playedMs`, `source`. Só inserção (`deleted` sempre `false`). |

Regra de conflito (igual no app e no hub): vence o `updatedAt` maior; empate → maior `deviceId`. Nunca apagar linha sincronizada; excluir = `deleted: true`.

## 5. Configuração (variáveis de ambiente)

**App (`apps/api`)**
| Variável | Padrão | Uso |
|---|---|---|
| `WATERSONG_DATA_DIR` | instalado: `%LOCALAPPDATA%\Watersong`; dev: `./.data` | Banco SQLite (`watersong.db`, WAL), `covers/`, `logs/`, config. Em dev e testes, **sempre** dentro do worktree (bloco do `CLAUDE.md`). |
| `WATERSONG_PORT` | `8090` | Porta (o valor salvo em Configurações tem prioridade). Endereço fixo `127.0.0.1`. |
| `WATERSONG_USERS_{0,1}_USERNAME` / `_DISPLAY_NAME` / `_PIN` | — | Seed opcional de perfis (dev/testes). `_PIN` opcional, 4 dígitos. |
| `WATERSONG_SECURE_COOKIE` | `false` | `true` atrás de HTTPS (Tailscale) |
| `WATERSONG_FAKE_SYSTEM` | `true` fora do app instalado | Usa implementações falsas para registro (`autostart`), seletor nativo e bandeja. |

Saem: `WATERSONG_LIBRARY_ROOT` (agora `library_roots`), `WATERSONG_COVER_CACHE` (agora dentro do data dir) e `DATABASE_*`.

**Hub (`apps/hub`)**: `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD`, `HUB_USERS_{0,1}_USERNAME/_PASSWORD`, `HUB_DOMAIN` (Caddy; subdomínio **DuckDNS**, ex.: `watersong-xyz.duckdns.org`, decisão de 2026-12-16). Exemplo em `deploy/hub/.env.example`.

## 6. Fora da v2 (não implementar)
Sincronizar arquivos de áudio, editar tags, foto de artista, recomendação personalizada além das regras do §3.10 ("feito para você", aprendizado por perfil), letras, CORS, registro de usuários pela tela, desconectar/revogar aparelho pela tela (o hub aceita revogação manual no banco), sync no Android (etapa 3).
