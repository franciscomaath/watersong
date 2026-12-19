# BUG-014: track_key fora das regras novas do SPEC (feat. + Ao Vivo, feat. no artista, travessão)

- **Responsável:** Dev Back (`TrackKey.java`, SPEC tarefa 3)
- **Severidade:** alta. K90 é o pior: a versão **ao vivo** recebe a chave da de **estúdio**, então favoritos, playlists e histórico de uma passam a valer para a outra, e o sync (etapa 2) espalha isso para os outros aparelhos. Mudar a chave depois exige migrar dados.
- **Lote do defeito:** `main` @ 8cbe2bc (o código é o de d844874; 8cbe2bc só muda o SPEC)
- **Regra:** SPEC › Modelo de dados › `norm`, decisões do Tech Lead em 8cbe2bc
- **Status:** corrigido e verificado em `main` @ ac8b491 (2026-12-19)

## Passos
`node scripts/track-key-crosscheck.mjs main`: compila o `TrackKey.java` do commit e compara com a tabela `tests/fixtures/track-key-cases.json` (53 casos da tabela + 22 das fixtures; ver `TRACK_KEY.md`).

## Esperado e obtido

| Caso | Artista / título | Esperado (SPEC 8cbe2bc) | Obtido (código) |
|---|---|---|---|
| K90 | João Teste / "Correnteza (feat. Convidada) (Ao Vivo)" | `joao teste\|correnteza ao vivo` | `joao teste\|correnteza` (= estúdio) |
| K91 | "João Teste (feat. Convidada)" / Correnteza | `joao teste\|correnteza` | `joao teste feat convidada\|correnteza` |
| K92 | João Teste / "Correnteza – Remastered 2011" (U+2013) | `joao teste\|correnteza` | `joao teste\|correnteza remastered 2011` |
| K95 | João Teste / "Correnteza — Remastered 2011" (U+2014) | `joao teste\|correnteza` | `joao teste\|correnteza remastered 2011` |

Resultado: 75 casos, 71 iguais, 4 divergentes. O caso novo K96 ("Eco Distante (Ao Vivo) [feat. Convidada]") já passa.

## Evidência
- `tests/.work/v2-main-crosscheck.log` (rodada de 2026-12-19).
- A tabela é a mesma que o Dev Back pode copiar para o teste de tabela do Java: `tests/fixtures/track-key-cases.json` (campo `expected` é o texto antes do SHA-1).

## Como verificar a correção
`node scripts/track-key-crosscheck.mjs <commit>`: 0 divergentes fora dos ⚠️ (K93/K94 continuam leitura do QA).

## Verificação (2026-12-19, `main` @ fc9fee6)
`node scripts/track-key-crosscheck.mjs main` → 75 casos, 74 iguais, 1 divergente:

| Caso | Artista / título | Esperado | Obtido |
|---|---|---|---|
| K91 | `João Teste (feat. Convidada)` / `Correnteza` | `joao teste\|correnteza` | `joao teste feat convidada\|correnteza` |

- Efeito: a mesma música com "(feat. …)" entre parênteses no **artista** vira outra chave; favorito/playlist/histórico não casam com a cópia sem feat (o grupo "correnteza" fica com 2 chaves). Também aparece na importação do MVP (`contract/65-import-mvp.spec.ts:92`).
- Causa provável: o corte do artista principal (`PRINCIPAL_END`) exige espaço antes de `feat`, e o `(feat. …)` entre parênteses do artista não passa pela remoção de feat. do `norm`.
- Atenção: o `TrackKeyTest` do back chama de "K91" o caso que aqui é K90 (feat. + Ao Vivo no título), então este K91 não está coberto lá.

## Verificação final (2026-12-19, `main` @ ac8b491)
`node scripts/track-key-crosscheck.mjs main` → 75 casos, 75 iguais, 0 divergentes (K91 ok). A importação do MVP (`contract/65-import-mvp.spec.ts`, tabela da track_key) também passa.
