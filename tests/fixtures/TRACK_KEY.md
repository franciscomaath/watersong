# Tabela da track_key (QA)

Gerado por `tests/fixtures/track-key-table.mjs` a partir de `track-key-cases.json`. Não edite à mão.

Regra: track_key = SHA-1 (hex) de norm(artista_principal) + "|" + norm(título). SPEC.md, Modelo de dados.

- **Esperado**: texto que entra no SHA-1 (`norm(artista principal)|norm(título)`).
- **Grupo**: casos do mesmo grupo têm a mesma chave; grupos diferentes, chaves diferentes.
- ⚠️ = o SPEC não decide sozinho; o valor é a leitura do QA e foi levado ao Tech Lead.
- Conferência contra o código do back: `node scripts/track-key-crosscheck.mjs <ref>` (da pasta `tests/`).

| Id | Artista (tag) | Título (tag) | Esperado | SHA-1 | Grupo | Nota |
|---|---|---|---|---|---|---|
| K01 | `João Teste` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | base: acento sai, minúsculas |
| K02 | `JOÃO TESTE` | `CORRENTEZA` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | caixa |
| K03 | `Joao Teste` | `Corrénteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | acento a mais ou a menos |
| K04 | `  João   Teste ` | `  Correnteza  ` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | espaços repetidos e nas pontas |
| K05 | `João Teste` | `Correnteza (2015 Remaster)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | SPEC: (2015 Remaster) |
| K06 | `João Teste` | `Correnteza - Remastered 2011` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | SPEC: - Remastered 2011 |
| K07 | `João Teste` | `Correnteza - 2011 Remaster` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | sufixo com remaster |
| K08 | `João Teste` | `Correnteza [Remasterizado 2009]` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | colchetes + remasterizado |
| K09 | `João Teste` | `Correnteza (Deluxe Edition)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | deluxe |
| K10 | `João Teste` | `Correnteza - Mono` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | mono |
| K11 | `João Teste` | `Correnteza (Stereo)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | stereo |
| K12 | `João Teste` | `Correnteza (Versão 2009)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | versão + ano |
| K13 | `João Teste` | `Correnteza - Version 2009` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | version + ano |
| K14 | `João Teste` | `Correnteza - 1999` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | sufixo só com ano |
| K15 | `João Teste` | `Correnteza (2019)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | parênteses só com ano |
| K16 | `João Teste` | `Correnteza (feat. Convidada Especial)` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | feat. no título |
| K17 | `João Teste` | `Correnteza feat. Convidada` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | feat. sem parênteses |
| K18 | `João Teste` | `Correnteza ft. Convidada` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | ft. |
| K19 | `João Teste` | `Correnteza featuring Convidada` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | featuring |
| K20 | `João Teste feat. Convidada Especial` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | artista principal: até ' feat' |
| K21 | `João Teste ft. Convidada` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | artista principal: até ' ft.' |
| K22 | `João Teste; Banda Silêncio` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | artista principal: até ';' |
| K23 | `João Teste/Banda Silêncio` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | artista principal: até '/' |
| K24 | `João Teste` | `Correnteza - Remastered 2011 - Mono` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | dois sufixos de versão |
| K25 | `João Teste` | `Correnteza (feat. Convidada) - Remastered 2011` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | feat. + remaster |
| K30 | `João Teste` | `Correnteza (Ao Vivo)` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` | correnteza-ao-vivo | SPEC: ao vivo é outra versão (NÃO casa com o estúdio) |
| K31 | `João Teste` | `Correnteza - Ao Vivo` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` | correnteza-ao-vivo | ao vivo como sufixo |
| K32 | `João Teste` | `Correnteza (ao vivo)` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` | correnteza-ao-vivo | minúsculas |
| K33 | `João Teste` | `Correnteza (Ao Vivo) - Remastered 2011` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` | correnteza-ao-vivo | remaster sai, ao vivo fica |
| K34 | `João Teste` | `Correnteza (Live)` | `joao teste\|correnteza live` | `6ed58ba8d1433e8f0d52fb7f566d45fff87a2e0b` | correnteza-live | live |
| K35 | `João Teste` | `Correnteza (Acústico)` | `joao teste\|correnteza acustico` | `51077e0801bc339a0fcd6937b97ca344f6ef4b57` | correnteza-acustico | acústico |
| K36 | `João Teste` | `Correnteza - Acoustic` | `joao teste\|correnteza acoustic` | `6be7f93fd80cd621290d436c0c14324c0209184e` | correnteza-acoustic | acoustic |
| K37 | `João Teste` | `Correnteza (Versão Acústica)` | `joao teste\|correnteza versao acustica` | `54d75a01098b0a5e94c84c9cb38d8cd3950a307a` | correnteza-versao-acustica | versão SEM ano fica |
| K38 | `João Teste` | `Correnteza (Radio Edit)` | `joao teste\|correnteza radio edit` | `2dcca45bffc299354372b7a89f40274a22127974` | correnteza-radio-edit | parênteses que não são versão da lista ficam |
| K39 | `Banda Silêncio` | `Tema (Parte 1)` | `banda silencio\|tema parte 1` | `546bbfbee9e56b40a2b9ab274c76647405b34b04` | tema-parte-1 | parênteses comuns ficam |
| K40 | `Banda Silêncio` | `Tema (Parte 1) - Remastered 2011` | `banda silencio\|tema parte 1` | `546bbfbee9e56b40a2b9ab274c76647405b34b04` | tema-parte-1 | só o remaster sai |
| K41 | `Convidada Especial` | `Correnteza` | `convidada especial\|correnteza` | `8967a5605da33ecfc007bca5c76321fdcbb3e176` | correnteza-convidada | outro artista, outra chave |
| K50 | `Simon & Garfunkel` | `Ponte Sintética` | `simon & garfunkel\|ponte sintetica` | `9ef48732fc4544a0737ff207774eddbc9600aa6d` | ponte | SPEC: '&' mantido no artista |
| K51 | `Simon & Garfunkel` | `Ponte Sintética (2015 Remaster)` | `simon & garfunkel\|ponte sintetica` | `9ef48732fc4544a0737ff207774eddbc9600aa6d` | ponte | & + remaster |
| K52 | `SIMON & GARFUNKEL feat. Convidada` | `Ponte Sintética` | `simon & garfunkel\|ponte sintetica` | `9ef48732fc4544a0737ff207774eddbc9600aa6d` | ponte | & + feat. no artista |
| K53 | `Simon` | `Ponte Sintética` | `simon\|ponte sintetica` | `695e28d49a3886b94445987b351622d295b7fc93` | ponte-simon | '&' não corta o artista |
| K54 | `Simon & Garfunkel` | `Ponte Sintética - Ao Vivo` | `simon & garfunkel\|ponte sintetica ao vivo` | `c6daa394a645b1f7cc71e25068e67c1034a04500` | ponte-ao-vivo | ao vivo |
| K60 | `Banda Silêncio` | `Eco, Distante!` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` | eco | pontuação sai |
| K61 | `Banda Silêncio` | `Eco Distante [Mono]` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` | eco | [Mono] |
| K62 | `Ｂａｎｄａ Silêncio` | `Ｅｃｏ Distante` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` | eco | NFKD: letras de largura total viram ASCII |
| K63 | `Banda Silêncio/Convidada Especial` | `Eco Distante` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` | eco | '/' no artista |
| K90 | `João Teste` | `Correnteza (feat. Convidada) (Ao Vivo)` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` | correnteza-ao-vivo | decisão do TL (SPEC, main 8cbe2bc): feat. sai só até fechar o parêntese; (Ao Vivo) fica e não casa com a de estúdio |
| K91 | `João Teste (feat. Convidada)` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | decisão do TL (8cbe2bc): norm vale para o artista também; o feat. entre parênteses sai |
| K92 | `João Teste` | `Correnteza – Remastered 2011` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | decisão do TL (8cbe2bc): travessão (U+2013) vale como ' - ' |
| K95 | `João Teste` | `Correnteza — Remastered 2011` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` | correnteza | decisão do TL (8cbe2bc): travessão longo (U+2014) também vale como ' - ' |
| K96 | `Banda Silêncio` | `Eco Distante (Ao Vivo) [feat. Convidada]` | `banda silencio\|eco distante ao vivo` | `97d6002500dfe2ce8778cc4c274f2c534bd6892c` | eco-ao-vivo | feat. entre colchetes sai até fechar o colchete; Ao Vivo fica |
| K93 ⚠️ | `Banda Silêncio` | `Don't Stop` | `banda silencio\|dont stop` | `71c6bf495aa559c660407d2b681a95d639c7aa4f` | dont-stop | apóstrofo: some ('dont') ou vira espaço ('don t')? Leitura do QA: some, para casar com 'Dont Stop'. |
| K94 ⚠️ | `Banda Silêncio` | `Rock & Roll de Teste` | `banda silencio\|rock & roll de teste` | `e62ba10874b2eb3c9a41b4d70b6d7590d84adf4b` | rock-roll | '&' no TÍTULO: o SPEC só fala do artista. Leitura do QA: mantém, como no artista. |

## Faixas das fixtures

Pares com a mesma chave em pastas diferentes (formato diferente): o catálogo deve resolver a chave para a faixa disponível.

| Pasta | Arquivo | Artista | Título | Esperado | SHA-1 |
|---|---|---|---|---|---|
| PC | `João Teste/Águas de Teste (2019)/01 Correnteza.mp3` | `João Teste` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` |
| PC | `João Teste/Águas de Teste (2019)/02 Maré Alta.mp3` | `João Teste` | `Maré Alta` | `joao teste\|mare alta` | `6dc90ee35152f32a59f1efbff98219c34a95ecb2` |
| PC | `João Teste/Águas de Teste (2019)/03 Remanso.mp3` | `João Teste` | `Remanso` | `joao teste\|remanso` | `0b8cb32f003a56939c1e67e952e19b8d93a4e8c1` |
| PC | `João Teste/Águas de Teste (2019)/04 Cachoeira.mp3` | `João Teste` | `Cachoeira` | `joao teste\|cachoeira` | `76f6197634a67fd54d30e9155e160cd2e991ce90` |
| PC | `Djanira Sintética/100% Ondas/1-01 Onda Longa.flac` | `Djanira Sintética` | `Onda Longa` | `djanira sintetica\|onda longa` | `86e8e74ec59862f6e44ac233ebeb0a7360f6ac4b` |
| PC | `Djanira Sintética/100% Ondas/1-02 Ressaca.flac` | `Djanira Sintética` | `Ressaca` | `djanira sintetica\|ressaca` | `316f4b089934b5cfb87e370b181e176bb5ba926e` |
| PC | `Djanira Sintética/100% Ondas/1-03 Espuma.flac` | `Djanira Sintética` | `Espuma` | `djanira sintetica\|espuma` | `54fb6790ed528214bb69c1b4753f934005bfca6d` |
| PC | `Djanira Sintética/100% Ondas/2-01 Maresia.flac` | `Djanira Sintética` | `Maresia` | `djanira sintetica\|maresia` | `5a38dad06c0464bf5e64779cdff23898f0a26883` |
| PC | `Banda Silêncio/Sem Capa [2022]/01 Pausa.mp3` | `Banda Silêncio` | `Pausa` | `banda silencio\|pausa` | `366fcc89214605163ffa74d141d3f767fcc09bc4` |
| PC | `Banda Silêncio/Sem Capa [2022]/02 Eco Distante.flac` | `Banda Silêncio` | `Eco Distante` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` |
| PC | `Banda Silêncio/Sem Capa [2022]/03 Participação.mp3` | `Convidada Especial` | `Participação` | `convidada especial\|participacao` | `287785acc9d4a830e956201cb81568eb9e815eaa` |
| PC | `Banda Silêncio/Sem Capa [2022]/04 Djanira.mp3` | `Banda Silêncio` | `Djanira` | `banda silencio\|djanira` | `48547214b0b0080dc08a590893a550a61638c655` |
| HD externo | `João Teste/Águas de Teste - Edição HD (2020)/01 Correnteza.flac` | `João Teste` | `Correnteza` | `joao teste\|correnteza` | `3a8d358ca80ab7cf9521c978693f267c5fbb757a` |
| HD externo | `João Teste/Águas de Teste - Edição HD (2020)/02 Maré Alta - Remastered 2011.flac` | `João Teste feat. Convidada Especial` | `Maré Alta - Remastered 2011` | `joao teste\|mare alta` | `6dc90ee35152f32a59f1efbff98219c34a95ecb2` |
| HD externo | `João Teste/Águas de Teste - Edição HD (2020)/03 Correnteza (Ao Vivo).flac` | `João Teste` | `Correnteza (Ao Vivo)` | `joao teste\|correnteza ao vivo` | `a3cfde58c11f4053776b0392276ba1002fadc9c8` |
| HD externo | `Simon & Garfunkel/Ponte de Teste/01 Ponte Sintética.mp3` | `Simon & Garfunkel` | `Ponte Sintética` | `simon & garfunkel\|ponte sintetica` | `9ef48732fc4544a0737ff207774eddbc9600aa6d` |
| HD externo | `Simon & Garfunkel/Ponte de Teste/02 Ponte Sintética (2015 Remaster).mp3` | `Simon & Garfunkel` | `Ponte Sintética (2015 Remaster)` | `simon & garfunkel\|ponte sintetica` | `9ef48732fc4544a0737ff207774eddbc9600aa6d` |
| HD externo | `Simon & Garfunkel/Ponte de Teste/03 Silêncio de Teste - Remastered 2011.mp3` | `Simon & Garfunkel` | `Silêncio de Teste - Remastered 2011` | `simon & garfunkel\|silencio de teste` | `c0bbc4990c5e11431783b5ac82d0c7859b25409a` |
| HD externo | `Simon & Garfunkel/Ponte de Teste/04 Feira de Teste (feat. Convidada Especial).mp3` | `Simon & Garfunkel` | `Feira de Teste (feat. Convidada Especial)` | `simon & garfunkel\|feira de teste` | `6863a1ed4ceaa2b6b67c953206ed64baf3f82676` |
| HD externo | `Simon & Garfunkel/Ponte de Teste/05 Ponte Sintética - Ao Vivo.mp3` | `Simon & Garfunkel` | `Ponte Sintética - Ao Vivo` | `simon & garfunkel\|ponte sintetica ao vivo` | `c6daa394a645b1f7cc71e25068e67c1034a04500` |
| HD externo | `Vários Artistas/Encontros de Teste/01 Onda Longa.mp3` | `Djanira Sintética; Banda Silêncio` | `Onda Longa` | `djanira sintetica\|onda longa` | `86e8e74ec59862f6e44ac233ebeb0a7360f6ac4b` |
| HD externo | `Vários Artistas/Encontros de Teste/02 Eco Distante [Mono].mp3` | `Banda Silêncio/Convidada Especial` | `Eco Distante [Mono]` | `banda silencio\|eco distante` | `731fc5d50d120eebc99e1af8d2376cd355672cc2` |
