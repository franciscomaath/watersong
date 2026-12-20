# Plano de testes do Watersong (QA)

## v2, etapa 1.5: Início vivo e tocagem infinita (tarefa 16)

Rodada: **20/12/2026**, `main @ 86ddb2a` (tarefas 14 e 15, BUG-021 e o ajuste do §3.10 de 0411098/6497577) mesclada em `test/qa`. Logs em `tests/.work/t16-*.txt`.
- Contrato completo, com dados novos: **477 passaram, 0 falharam** → `t16-contract.txt`. Inclui o Descobrir (25 casos), a regressão de PIN e login (`00-auth`, `01-local-only`, `02-profiles`, `90-setup`) e o BUG-021, agora sem `test.fail`.
- e2e com Vite, 1366px e 390px: **52 passaram, 0 falharam** → `t16-e2e.txt` (7 casos novos × 2 telas; `e2e/01-shell` cobre o PIN na tela).
- Jar empacotado (`--packaged`): checagem da tela **12/12 OK** → `t16-jar-up.txt`; e2e contra a tela do jar **52/52** → `t16-e2e-packaged.txt`; contrato do Descobrir no jar **25/25** → `t16-c95-packaged.txt`.
- Rodada anterior em `e104cb4` (regras antigas do §3.10): Descobrir 23/23, Início vivo 9/10 (o 1 era do teste: no celular o botão de repetir só existe no Agora tocando).

Fixture nova: `npm run fixtures:discover` → `fixtures/library-discover/` (170 faixas de 2 s, 58 álbuns, tons do ffmpeg) + `fixtures/expected-discover.json`. Cobre:
- 9 gêneros com ≥ 10 faixas (a API mostra 8; "Rap/Hip Hop", com 10, é o 9º);
- "Rock"/"rock"/"Róck"; "Jazz; Blues / Soul" (divide no `;`, não no `/`); "Samba;;"; "(17)" e "1990" em FLAC;
- Bossa Nova com 9 faixas e anos 1899/2099 (sem década); anos 60 com 9 e anos 70 com 10;
- "Dona Dominante" (20 faixas de um artista); metade dos álbuns com capa.

Cada teste sobe uma API própria com essa biblioteca e 2 perfis novos (`support/discover.ts`): contrato nas portas 8083 (e 8084 vazia); e2e na 8085, com um Vite extra na 5175 (ou a tela do jar no `--packaged`).

`contract/95-discover-radio` (§3.10):
- `discover/home`: 401 sem sessão; formato; data local; gêneros iguais ao oráculo (top 8, desempate pelo nome, grafia mais comum); normalização; até 12 álbuns por linha sem repetir; décadas ≥ 10 faixas em ordem; destaque com capa e fora do Redescubra; mesmo perfil/dia = mesma resposta, outro perfil = outro sorteio; remoto = local; biblioteca vazia → listas `[]` e `featured: null`; depois de tocar o destaque, ele muda e sai do Redescubra.
- `radio/next`: 400 fora dos limites (6 sementes, 501 exclusões, limit 0/51/-1, década 1985/-10, chave nula); limites aceitos; padrão 20; sem repetir; excluídas e sementes nunca voltam; filtros de gênero (sem caixa/acento, `/` não divide) e de década devolvem exatamente as faixas certas; nunca o mesmo artista em seguida; ≤ floor(limit × 0,3) do artista das sementes; **≤ 3 de qualquer outro artista**; **mesmo gênero domina** (estatístico: ≥ 29% em 20 rodadas; simulação: regra nova ≈ 38%, antiga ≈ 19%); pulada 2× em 30 dias só entra no fim; remoto.

`e2e/08-inicio-vivo` (1366px e 390px):
- perfil novo: "Comece por aqui", "Tocar tudo no aleatório", linhas e botões certos, sem rolagem lateral, alvos acessíveis;
- gênero e década iniciam a rádio filtrada;
- álbum acaba e segue com "Sugestões" (semente, exclusões, outro artista em seguida, plays com `source: "queue"`);
- chave desligada para no fim; religar salva no aparelho e volta a pedir;
- repetir "fila" e repetir "faixa" têm prioridade (a rádio não é chamada);
- com histórico: "Álbum do dia" no lugar de "Comece por aqui"; o perfil sem plays continua com "Comece por aqui".

Manual: `manual/instalacao-windows.md` parte H (passos 45–53) e `manual/iphone.md` parte G (24–29, com a tela bloqueada entrando nas sugestões).

| # | Critério (SPEC etapa 1.5) | Teste | Status |
|---|---|---|---|
| 1 | Perfil novo: destaque, "Tocar tudo no aleatório" e linha de gênero/década | `contract/95` (home), `e2e/08` perfil novo | ✅ |
| 2 | Destaque e Redescubra iguais no mesmo dia e diferentes no outro | `contract/95` (mesmo dia; perfis diferentes sorteiam diferente) | ✅ mesmo dia · ⚠️ troca de dia só no manual (passo 53): a API não deixa mudar a data no teste |
| 3 | Álbum até o fim com a chave ligada: segue, sem repetir faixa da fila, sem o mesmo artista em seguida | `contract/95` (variedade), `e2e/08` Sugestões | ✅ |
| 4 | Chave desligada para; repetir "tudo"/"uma" tem prioridade | `e2e/08` | ✅ |
| 5 | Igual no PC e no iPhone | `e2e/08` em 1366px e 390px | ✅ tela · ⚠️ iPhone real (`manual/iphone.md` G) |

## v2, etapa 1: critérios de pronto

Última rodada: **20/12/2026**, `main @ caba493` (PIN na API e na tela d473d93, BUG-020, ícone, instalador 2.0.3) mesclada em `test/qa`. Logs em `tests/.work/v2-cab-*.txt`.
- Contrato, com dados novos: **452 passaram, 0 falharam** → `v2-cab-contract.txt`. Um desses é o caso do BUG-021, que conta como "passou" porque está marcado como falha esperada (`test.fail`).
- e2e com Vite, em 1366px e 390px: **38 passaram, 0 falharam** → `v2-cab-e2e.txt`. São 6 casos novos de PIN:
  - no PC, sem PIN;
  - pelo Tailscale: sem PIN, PIN errado/certo, "Trocar de perfil" e bloqueio com o aviso "Muitas tentativas";
  - Configurações → Perfis: definir, trocar e tirar PIN.
- Tabela da track_key: **75 casos, 75 iguais** → `v2-cab-crosscheck.txt`.
- Jar empacotado (`--packaged`): checagem da tela **12/12 OK**, com o manifest `application/manifest+json` (BUG-017 verificado) → `v2-cab-jar-up.txt`. e2e contra a tela do jar: **38 passaram, 0 falharam** → `v2-cab-jar-e2e.txt`.
- Instalador para o roteiro manual: `watersong\dist\exe\Watersong-2.0.3.exe` (79.857.664 bytes, segundo o TL).
- Ajustes de teste nesta rodada:
  - a tela do PIN usa 4 caixas sobre um campo "PIN de 4 dígitos", que envia sozinho no 4º dígito (helper `typePin`);
  - `contract/65` pula "o que entrou" quando a importação não rodou na mesma rodada. Rodar o contrato duas vezes no mesmo banco dava falso ❌, porque outras suítes apagam os favoritos importados.

Rodada de 19/12 (`ac8b491`):
- Contrato: **426 passaram, 0 falharam** → `tests/.work/v2-ac8-contract.txt`.
- Importação do MVP com dados novos (`contract/65`, `90`, `99`): **39 passaram**, contagem exata de 3 favoritos → `v2-ac8-import-novo.txt`. Na suíte completa, um favorito apagado antes (lápide de sync) não volta a ser importado; o teste `65` aceita isso (última escrita vence).
- e2e (Chromium do cache do workspace, 1366px e 390px): **32 passaram, 0 falharam** → `v2-ac8-e2e.txt`.
- Tabela da track_key: `node scripts/track-key-crosscheck.mjs main` → **75 casos, 75 iguais**.
- Instalador para o roteiro manual: `watersong\dist\exe\Watersong-2.0.0.exe` (79.604.736 bytes), gerado pelo TL a partir de `07b355e`, com `-Pweb`. O de `ac8b491` abria com 404, porque o jar estava sem a tela.

### Jar empacotado (tela embutida, como no instalador)
O e2e normal usa o Vite e não passava pela tela que o jar serve, e por isso o 404 do instalador escapou. Entrou na regressão em `main @ 07b355e`:
1. `node scripts/qa-env.mjs up --packaged --ref main` faz o build do web, depois `mvnw -Pweb clean package` (como `scripts/build-installer.ps1`). Ele exige `BOOT-INF/classes/static/index.html` no jar, sobe o jar em 8081 com os dados em `tests/.work/data` e confere a tela embutida:
   - `GET /` e `/assets/*`;
   - rotas da tela recarregadas (`/library`, `/favorites`, `/settings`);
   - `manifest.webmanifest` e `sw.js`;
   - `/api/*`, que não pode cair na tela.
   Para conferir de novo: `node scripts/qa-env.mjs check-front`.
2. O e2e inteiro contra a tela do jar: `$env:WS_WEB_URL='http://localhost:8081'; npx playwright test --project=e2e-desktop --project=e2e-mobile`.

Resultado em `07b355e`:
- Checagem da tela: 12 checagens, 11 OK. `GET /` → 200 HTML. **O manifest vem como `application/octet-stream`** (BUG-017) → `v2-jar-up.txt`, `v2-jar-check-front.txt`.
- e2e: **30 passaram, 2 falharam**. As duas falhas são o teste do manifest do BUG-004, em 1366px e 390px → `v2-jar-e2e.txt`.

Rodada anterior (`fc9fee6`): contrato 359 ✓ / 6 ✗ / 61 não rodaram, e2e 32 ✓, track_key 74/75 → `v2-fc9-*.txt`.

### Mudança de contrato: PIN no lugar da senha (`main @ fbd7e81`, 20/12/2026)
Decisão do Francisco (§3.1): a senha saiu. Cada perfil tem um **PIN opcional de 4 dígitos**, pedido só no acesso remoto e só para o perfil que tem PIN.
- `POST /api/auth/login` saiu.
- O seletor (`GET /api/auth/profiles` com `hasPin`, `POST /api/auth/select {userId, pin}`) funciona no PC e pelo celular.
- No PC o `pin` é ignorado e o acesso nunca é bloqueado.
- Remoto: PIN errado → 401 "PIN incorreto". Depois de 5 erros seguidos → 429 + `Retry-After` por 5 minutos. O acerto zera a contagem.
- Rota nova `PUT /api/settings/profiles/{id}/pin` (só no PC): 204, 400 fora de 4 dígitos, 404, e zera o bloqueio.
- Setup aceita `pin` (null ou 4 dígitos). Seeds `WATERSONG_USERS_{n}_PIN`.

Testes (rodados em caba493, todos ✅ menos o BUG-021):
- `support/`: o login por senha saiu. `loginAs` usa o seletor e manda o PIN só no remoto. Helpers novos: `setPin`, `listProfiles`, `profileId`. `.env.qa` gera `WS_PIN0` (Ana com PIN; Bia sem).
- `contract/00-auth`: `/api/auth/login` não abre mais sessão. `select` devolve 200 com cookie de 30 dias e sem segredo no corpo. PIN errado (remoto) → 401. Troca o id da sessão.
- `contract/02-profiles` (reescrito):
  - lista com `hasPin`, no PC e com os 13 cabeçalhos remotos do §1.1;
  - no PC, entra sem PIN, ou com PIN errado/nulo;
  - remoto, para cada cabeçalho: sem PIN → 401, com o certo → 200 com `localAccess:false`; PINs malformados; Bia entra direto; sessão remota → Configurações 403;
  - **bloqueio**: 5 erros → 429 com `Retry-After` entre 241 e 300, mesmo com outro cabeçalho; o PC e a Bia continuam entrando; o acerto zera; `PUT pin` zera;
  - **`PUT pin`**: definir, trocar e tirar; inválidos → 400 `errors.pin`; 404; sem sessão 401; remoto 403.
- `contract/01-local-only`: o seletor saiu da lista de rotas só locais; `PUT …/pin` entrou. A sessão remota agora é aberta pelo seletor com PIN.
- `contract/90-setup`: perfis com `pin`, validação do PIN, e no fim o acesso remoto com e sem PIN. O `pin` numérico (`1234` sem aspas) era aceito pelo setup (BUG-021, corrigido e verificado em 86ddb2a).
- `e2e/01-shell`:
  - no PC, o perfil com PIN entra sem campo de PIN;
  - pelo Tailscale, aparece o seletor, a Bia entra direto e não há Configurações;
  - a Ana pede o PIN: o campo "PIN de 4 dígitos" já vem com foco e teclado numérico; errado → "PIN incorreto" e campo limpo; certo → entra;
  - 5 erros → "Muitas tentativas. Tente de novo em 5 min." e campo travado; no PC a Ana continua entrando;
  - Configurações → Perfis: definir (recusa 2 dígitos), trocar e tirar o PIN da Bia, conferindo pela API.
- `manual/instalacao-windows.md` refeito para o PC de verdade (Área Restrita agora opcional):
  - atualizar 2.0.x sem desinstalar (BUG-019);
  - ícone no Iniciar, no atalho e em Aplicativos;
  - seletor de pasta na frente da janela (BUG-020);
  - PIN no assistente, nas Configurações e no iPhone, incluindo o bloqueio.

| # | Critério (SPEC etapa 1) | Automático | Teste | Status |
|---|---|---|---|---|
| 1 | Instala pelo .exe num Windows limpo sem Docker/Java, janela própria, assistente | não (o QA não executa o .exe) | `manual/instalacao-windows.md` A–D (PC) e F (Área Restrita, opcional) | ⚠️ manual (2.0.2 instalada pelo Francisco e a tela abre; a 2.0.3 traz a correção do BUG-020 e o ícone, a conferir pelo roteiro) |
| 2 | Duas pastas lidas; desconectar uma esconde as faixas; reconectar sem reler tudo | API e tela | `contract/15-roots-offline`, `e2e/07-offline` | ✅ |
| 3 | Busca `joao` → João, `coreteza` → Correnteza | API e tela | `contract/30-search`, `e2e/02-fluxo`, `e2e/05-busca-artista` | ✅ |
| 4 | Favorito de faixa removida fica como "não está neste aparelho" | API e tela | `contract/15-roots-offline`, `e2e/07-offline` | ✅ |
| 5 | Pelo Tailscale (iPhone), sem Configurações e `/api/settings/**` → 403 | API (cabeçalhos de proxy e Tailscale) e tela com `Tailscale-User-Login` | `contract/01-local-only`, `contract/02-profiles`, `e2e/01-shell` | ✅ em caba493, com o PIN · ⚠️ iPhone real (`manual` G) |
| 6 | Abrir duas vezes não cria duas instâncias; "Abrir com o Windows" liga e desliga | só a API de autostart | `contract/85-settings-system`, `manual` A e E | ⚠️ manual |
| 7 | Critérios do MVP (player, stream, perfis) | API e tela | todo o contrato e o e2e, também contra a tela do jar | ✅ em caba493, com Vite e com a tela do jar |

Bugs v2:
- Corrigidos e verificados: BUG-010, 011, 012, 014, 015 e 016.
- BUG-013 (menu da bandeja): corrigido no código; falta conferir na tela, no passo 20 do roteiro manual.
- BUG-017 (manifest do PWA com tipo errado no jar, Dev Back): ✅ corrigido em ef8f47b e verificado em caba493 (`check-front` 12/12; e2e do jar 38/38).
- [BUG-021](bugs/BUG-021-setup-aceita-pin-numerico.md) (setup aceitava `pin` numérico, Dev Back): ✅ corrigido em ad8baf7 e verificado em `main @ 86ddb2a` (400 `errors["profiles[0].pin"]`; `test.fail` retirado).
- Relatados pelo Francisco na 2.0.x e acompanhados pelo TL:
  - BUG-018 (bandeja sem tela): corrigido na `main`.
  - BUG-019 (a versão antiga não fechava na atualização): corrigido na `main`; conferir no passo 4 do roteiro.
  - BUG-020 (seletor de pasta abre atrás da janela): corrigido na `main` (caba493, instalador 2.0.3). Só dá para conferir com o app instalado: passos 12 e 31.
  - Sem ícone no Iniciar: corrigido em fbd7e81; conferir nos passos 8 a 11.

A regressão completa inclui:
- contrato, e2e e track_key;
- o jar empacotado (`--packaged`, `check-front` e o e2e contra a tela do jar).

Rode o contrato sempre com dados novos (`qa-env up`).

Pendente para o Francisco (`manual/instalacao-windows.md`):
- critério 1;
- atualização sem desinstalar;
- ícone;
- seletor de pasta;
- PIN;
- critério 5 no iPhone real;
- critério 6;
- bandeja.

## MVP (histórico)

Referência: **Critérios de pronto** do `SPEC.md`, contrato `docs/api-contract.md` e o visual de `docs/prototipo.html`
(o protótipo chegou; a comparação visual entra depois do passe visual do Dev Front. Fora do MVP: cores da capa no fundo, visualizador, letras. Hoje os testes usam as regras do SPEC: sem rolagem lateral, alvos ≥ 44px, tema claro/escuro).

Última rodada: **16/12/2026**, lote `main @ e2a4592` (inclui a busca nova, 9ca9740, e o BUG-009), banco zerado, suíte completa:
- dev (API 8081 + Vite 5174): 133 passaram, 0 falharam (`tests/.work/busca-dev-run.log`);
- `docker compose` isolado (`-p wsqa`, nginx 8091): 132 passaram, 1 pulado (reinício da API), 0 falharam (`tests/.work/busca-compose-run.log`);
- os testes novos (busca pelo artista/álbum e BUG-009) falham na `main` antiga 0405095: 9 de contrato e 6 e2e (`tests/.work/busca-old-contract.log`, `busca-old-e2e.log`).
Back-end `./mvnw test`: 54 testes, 0 falhas, segundo o Dev Back em 9ca9740 (não rodado pelo QA nesta rodada).
Fixtures: 13 faixas (nova: "Djanira", da Banda Silêncio, para testar título antes de artista).
Legenda: ✅ passou · ❌ falhou (bug aberto) · ⚠️ manual pendente · ⏳ ainda não implementado.

## Como rodar

```bash
cd tests
npm ci && npx playwright install chromium
npm run fixtures                     # recria tests/fixtures/library do zero (ffmpeg)
npm run fixtures:discover            # recria tests/fixtures/library-discover (Início vivo e rádio)
node scripts/qa-env.mjs lote [branches...]   # lote descartável qa/lote = main + branches (nunca no test/qa)
node scripts/qa-env.mjs up           # Postgres 5434 + API 8081 + Vite 5174, banco zerado
npx playwright test                  # contrato + e2e desktop (1366px) + e2e celular (390px)
node scripts/qa-env.mjs down
```
PIN de teste (v2): gerado em `tests/.env.qa` (fora do git). Backend: `cd apps/api && ./mvnw test`.

## 1. Critérios de pronto

| # | Critério | Como verifico | Teste | Status |
|---|---|---|---|---|
| C1 | Scan da pasta de teste (MP3 + FLAC) popula artistas, álbuns, faixas e capas | Banco zerado → `POST /scan` → 13 faixas, 4 álbuns, 5 artistas, 0 erros; tags batem com `fixtures/expected.json`; capas embutida e `folder.jpg` em 96/300/600 | `contract/10-scan` (1º scan, tags), `contract/20-catalog`, `contract/50-covers` | ✅ |
| C1b | 2º scan sem mudanças não reprocessa nada | 2º scan: `filesProcessed 0`, `filesSkipped 12`; mudar o `mtime` de 1 arquivo reprocessa só ele, sem duplicar | `contract/10-scan` | ✅ |
| C2 | Busca: `joao` → João, `Coreteza` → Correnteza | API: artista "João Teste"; Correnteza em 1º; nome do artista traz as faixas e os álbuns dele. Navegador: `coreteza`, `joao` e `joao teste` (filtros Músicas e Álbuns) na tela Buscar | `contract/30-search`, `e2e/02-fluxo` (passo busca), `e2e/05-busca-artista` | ✅ |
| C3 | Arrastar a barra de progresso funciona (206 + Content-Range) | API: Range no meio → 206, bytes exatos, `Content-Range`; aberto e sufixo; 416 fora do arquivo. Navegador: clicar a 75% da barra → `currentTime` ~6 s e respostas 206 do `/api/stream` | `contract/40-stream`, `e2e/02-fluxo` (passo seek) | ✅ (também via nginx) |
| C4 | iPhone (PWA): toca com tela bloqueada e controles da tela de bloqueio | Roteiro manual com o Francisco | `manual/iphone.md` | ✅ aprovado pelo Francisco no iPhone (16/12/2026, relatado pelo Tech Lead; zoom ao tocar removido em bebec6a) |
| C5 | Dois usuários: favoritos, playlists e histórico separados | Usuário 0 e 1 pela API: favoritos, `TrackDto.favorite`, playlist da outra → 404 em todas as rotas, `recent` separado. Navegador: desktop usa a Ana, celular a Bia | `contract/80-isolation`, `e2e/02-fluxo` | ✅ |
| C5b | Cada reprodução gera registro em `plays` com `played_ms` | API: `POST /plays` 201; navegador: trocar de faixa envia o play da anterior com `playedMs > 0` e < duração (seek não conta); conferido na tabela `plays` | `contract/60-plays`, `e2e/02-fluxo` (passo próxima faixa) | ✅ |
| C6 | Sem login, `/api/stream/*` → 401 | 15+ rotas protegidas sem cookie, com Range, cookie falso, cookie depois do logout | `contract/00-auth` | ✅ |
| C7 | Testes do back-end passando | `./mvnw test` no lote | manual (comando) | ✅ 51 testes, 0 falhas (0e69e8f) |
| C7b | `docker compose up` sobe tudo do zero | Projeto isolado `docker compose -p wsqa` (portas e volumes próprios) → sobe do zero; suíte inteira via nginx; `sw.js`, manifest, ícones, fallback do SPA, Range 206/416 pelo nginx | `npx playwright test` com `WS_API_URL=WS_WEB_URL=http://localhost:8091` | ✅ (BUG-004 corrigido: `application/manifest+json`, no-cache) |

## 2. Contrato da API (rota → caso de teste)

| Rota | Casos | Teste | Status |
|---|---|---|---|
| Formato de erro (§1) | ProblemDetail com `type`, `title`, `status`, `detail`, `instance`; 400 com `errors` | todos via `support/api.ts → expectProblem` | ✅ (BUG-001 corrigido) |
| `POST /api/auth/login` | 200 UserDto + cookie HttpOnly/SameSite=Lax/30 dias; senha errada = usuário inexistente; 400 com `errors`; JSON quebrado 400; troca o id da sessão | `contract/00-auth` | ✅ |
| `POST /api/auth/logout` | 204, apaga o cookie, cookie antigo vira 401; sem sessão 204 | `contract/00-auth` | ✅ |
| `GET /api/me` | 401 sem sessão; sessão sobrevive a reiniciar a API | `contract/00-auth`, `contract/99-session-restart` | ✅ |
| `POST /api/library/scan` · `GET /scan/status` | 202 + status; scan em andamento não inicia outro; contadores | `contract/10-scan` | ✅ |
| `GET /api/artists`, `/{id}` | paginação, ordem, "Artista desconhecido", contagens, 404, id não numérico 400 | `contract/20-catalog` | ✅ |
| `GET /api/albums`, `/{id}` | sort title/year/recent, faixas por disco e número, `coverUrl`, "Álbum desconhecido", 404 | `contract/20-catalog` | ✅ |
| `GET /api/tracks` | campos do TrackDto, `bitDepth` 24/16/null, bitrate de FLAC preenchido, duração ±100 ms, `size>200` → 200, `page<0`/`size<1` → 400 | `contract/10-scan`, `contract/20-catalog` | ✅ |
| `GET /api/search` | joao, Coreteza, prefixo `dja`, acento nos 2 sentidos, `100%`, `[`, q vazio, limit 10/50; regra nova (9ca9740): nome do artista traz faixas e álbuns dele na ordem do álbum, título do álbum traz as faixas, título antes de artista (`djanira`), empate por artista/disco/faixa | `contract/30-search` | ✅ (relato do Francisco: "iron maiden" vinha sem músicas e álbuns; corrigido em 9ca9740) |
| `GET /api/stream/{id}` | 200 inteiro + Accept-Ranges + MIME; 206 meio/aberto/sufixo; 416; 404 inexistente e arquivo sumido; path traversal | `contract/40-stream` | ✅ (BUG-002 corrigido; traversal: API 400, nginx normaliza e cai no index.html, nada vaza) |
| `GET /api/covers/{id}` | 96/300/600 quadrado JPEG, padrão 300, Cache-Control + ETag + 304, size inválido 400, sem capa 404 | `contract/50-covers` | ✅ |
| `POST /api/plays` | 201 {id}; todos os `source`; `playedMs` 0; `startedAt` opcional; 400 source inválido/negativo/ausente; 404; `userId` do corpo ignorado | `contract/60-plays` | ✅ |
| `GET /api/plays/recent` | 1 por faixa, mais nova primeiro, limit | `contract/60-plays` | ✅ |
| `PUT/DELETE /api/favorites/{id}` · `GET /api/favorites` | idempotente, ordem, `favorite` no TrackDto, 404 | `contract/70-favorites-playlists` | ✅ |
| `/api/playlists` (GET, POST, GET id, PATCH, DELETE, POST tracks, DELETE position) | ciclo completo, `Location`, trim, 1..100 caracteres, faixa repetida, `coverUrls`, renumeração, 400/404, playlist de outro usuário → 404 | `contract/70-favorites-playlists`, `contract/80-isolation` | ✅ |

## 3. Web no navegador (Playwright, 1366px e 390px)

| Caso | Teste | Status |
|---|---|---|
| Login errado mostra alerta e não entra | `e2e/01-shell` | ✅ |
| Layout: desktop com lateral + barra do player; celular com abas embaixo, sem barra do player | `e2e/01-shell` | ✅ |
| Navegar Início/Buscar/Biblioteca (3 filtros)/Agora tocando sem rolagem lateral; alvos ≥ 44px; botões só com ícone têm nome | `e2e/01-shell` | ✅ (BUG-005 corrigido; link dentro de frase isento, como no WCAG 2.5.8) |
| Tema claro troca na hora e persiste após recarregar | `e2e/01-shell`, `e2e/02-fluxo` | ✅ |
| Sair → login; sessão morta | `e2e/01-shell` | ✅ |
| Fluxo vertical: login → álbum → tocar → seek (206) → pausar → próxima (play gravado) → busca `coreteza`/`joao` → favoritar → playlist (criar, abrir, apagar) → "Continuar ouvindo" → tema claro em todas as telas | `e2e/02-fluxo` | ✅ (BUG-003 corrigido; no celular o Agora tocando é uma camada sobre a tela) |
| Botão "Ler biblioteca": 202, resumo "0 novas, 0 erros.", botão volta, catálogo sem duplicar; scan sem login → 401 | `e2e/03-scan` | ✅ (Início vazio não automatizado: exige banco sem faixas) |
| PWA: manifest com tipo e campos certos | `e2e/01-shell` | ✅ |
| Agora tocando: fundo `inert` (fora da árvore de acessibilidade do Chrome e do Tab), controles da camada, seek, Fila por cima toca a escolhida, fechar devolve o fundo, Fila pela barra no desktop | `e2e/04-agora-tocando` | ✅ (BUG-006, BUG-007 e BUG-008 corrigidos) |
| Busca por artista: `joao teste` com os filtros Tudo, Músicas (4 faixas na ordem) e Álbuns (abre o álbum); `djanira`: título antes de artista | `e2e/05-busca-artista` | ✅ |
| Criar playlist com nome vazio ou só espaços: avisa, foca o campo, `aria-invalid`, não cria; com nome aparece na hora na Biblioteca e na lateral (desktop); pelo diálogo do "+" cria e adiciona a faixa | `e2e/06-playlist-nome-vazio` | ✅ (BUG-009 corrigido; toque real no iPhone com teclado aberto fica com o Francisco) |
| Comparação visual com `docs/prototipo.html` | a fazer | ⏳ depois do passe visual do Dev Front |

## 4. Manual

| Caso | Onde | Status |
|---|---|---|
| iPhone PWA: instalar, tocar com tela bloqueada, controles da tela de bloqueio, Media Session | `manual/iphone.md` | ✅ aprovado pelo Francisco (relatado pelo Tech Lead) |
| `docker compose up` do zero | este plano, C7b | ✅ |

## 5. Bugs

| Bug | Dono | Status |
|---|---|---|
| [BUG-001](bugs/BUG-001-problemdetail-sem-type-instance.md) erros sem `type`/`instance` | Dev Back | ✅ corrigido, verificado em e171d90 |
| [BUG-002](bugs/BUG-002-stream-erros-fora-do-formato.md) stream: 404 sem corpo, 416 com o arquivo inteiro | Dev Back | ✅ corrigido, verificado em e171d90 |
| [BUG-003](bugs/BUG-003-dialog-sem-nome-acessivel.md) `<dialog>` sem nome acessível | Dev Front | ✅ corrigido, verificado em 0f2ffc6 |
| [BUG-004](bugs/BUG-004-manifest-mime.md) `manifest.webmanifest` como `application/octet-stream` | Dev Front | ✅ corrigido, verificado em 0f2ffc6 |
| [BUG-005](bugs/BUG-005-alvos-desktop-menores-que-44.md) alvos < 44px no desktop (avatar, barra de progresso, volume) | Dev Front | ✅ corrigido, verificado em 0e69e8f |
| [BUG-006](bugs/BUG-006-link-artista-agora-tocando-28px.md) link do artista no Agora tocando com 28px | Dev Front | ✅ corrigido, verificado em 1a0f780 |
| [BUG-007](bugs/BUG-007-esc-fecha-fila-e-agora-tocando.md) Esc com a Fila aberta fecha também o Agora tocando | Dev Front | ✅ corrigido, verificado em 1a0f780 |
| [BUG-008](bugs/BUG-008-artista-longo-sem-reticencias.md) nome longo de artista no Agora tocando cortado sem "…" | Dev Front | ✅ corrigido, verificado em 0405095 |
| [BUG-009](bugs/BUG-009-playlist-nome-vazio-sem-aviso.md) "Criar" playlist com nome vazio não fazia nada nem avisava (relato do Francisco) | Dev Front | ✅ corrigido, verificado em e2a4592 |
