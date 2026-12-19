#!/usr/bin/env node
// Gera, a partir de track-key-cases.json:
//   - TRACK_KEY.md: tabela entrada → texto normalizado → SHA-1, para cruzar com os testes do Dev Back;
//   - mvp-export.json: exportação do MVP inventada (POST /api/settings/import/mvp). A playlist
//     "Tabela track_key" da qa_ana tem um item por caso, na ordem da tabela: depois da importação,
//     o teste compara o trackKey de cada item com o SHA-1 esperado.
//
//   node fixtures/track-key-table.mjs        (da pasta tests/)

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const table = JSON.parse(readFileSync(join(HERE, 'track-key-cases.json'), 'utf8'));
const pc = JSON.parse(readFileSync(join(HERE, 'expected.json'), 'utf8'));
const hd = JSON.parse(readFileSync(join(HERE, 'expected-hd.json'), 'utf8'));

export const sha1 = (s) => createHash('sha1').update(s, 'utf8').digest('hex');

// ---- TRACK_KEY.md ----
const esc = (s) => String(s).replaceAll('|', '\\|');
const show = (s) => `\`${esc(s)}\``;
const lines = [
  '# Tabela da track_key (QA)',
  '',
  'Gerado por `tests/fixtures/track-key-table.mjs` a partir de `track-key-cases.json`. Não edite à mão.',
  '',
  `Regra: ${table.rule}`,
  '',
  '- **Esperado**: texto que entra no SHA-1 (`norm(artista principal)|norm(título)`).',
  '- **Grupo**: casos do mesmo grupo têm a mesma chave; grupos diferentes, chaves diferentes.',
  '- ⚠️ = o SPEC não decide sozinho; o valor é a leitura do QA e foi levado ao Tech Lead.',
  '- Conferência contra o código do back: `node scripts/track-key-crosscheck.mjs <ref>` (da pasta `tests/`).',
  '',
  '| Id | Artista (tag) | Título (tag) | Esperado | SHA-1 | Grupo | Nota |',
  '|---|---|---|---|---|---|---|',
  ...table.cases.map((c) => `| ${c.id}${c.ambiguous ? ' ⚠️' : ''} | ${show(c.artist)} | ${show(c.title)} | ${show(c.expected)} | \`${sha1(c.expected)}\` | ${c.group} | ${esc(c.note)} |`),
  '',
  '## Faixas das fixtures',
  '',
  'Pares com a mesma chave em pastas diferentes (formato diferente): o catálogo deve resolver a chave para a faixa disponível.',
  '',
  '| Pasta | Arquivo | Artista | Título | Esperado | SHA-1 |',
  '|---|---|---|---|---|---|',
  ...[pc, hd].flatMap((m) => m.tracks.filter((t) => t.trackKeyNorm).map((t) =>
    `| ${m.label} | ${show(t.relPath)} | ${show(t.artist)} | ${show(t.title)} | ${show(t.trackKeyNorm)} | \`${sha1(t.trackKeyNorm)}\` |`)),
  '',
];
writeFileSync(join(HERE, 'TRACK_KEY.md'), lines.join('\n'));

// ---- mvp-export.json ----
const snap = (t, albumTitle) => ({ title: t.title, artistName: t.artist, albumTitle: albumTitle ?? t.album, durationMs: t.nominalDurationMs });
const byKey = (m, norm) => m.tracks.find((t) => t.trackKeyNorm === norm);
const correntezaPc = byKey(pc, 'joao teste|correnteza');
const ondaPc = byKey(pc, 'djanira sintetica|onda longa');
const remansoPc = byKey(pc, 'joao teste|remanso');
const ponteHd = byKey(hd, 'simon & garfunkel|ponte sintetica');
const ausente = { title: 'Canção Que Não Existe', artistName: 'Artista Ausente', albumTitle: 'Álbum Ausente', durationMs: 200000 };

const exp = {
  format: 'watersong-mvp-export',
  version: 1,
  exportedAt: '2026-12-16T21:00:00Z',
  users: [
    { username: 'qa_ana', displayName: 'Ana QA' },
    { username: 'qa_bia', displayName: 'Bia QA' },
    { username: 'qa_fantasma', displayName: 'Perfil que não existe no app' },
  ],
  favorites: [
    { username: 'qa_ana', createdAt: '2026-11-01T10:00:00.000Z', ...snap(correntezaPc) },
    { username: 'qa_ana', createdAt: '2026-11-02T10:00:00.000Z', ...ausente },
    { username: 'qa_bia', createdAt: '2026-11-03T10:00:00.000Z', ...snap(ondaPc) },
    { username: 'qa_fantasma', createdAt: '2026-11-04T10:00:00.000Z', ...snap(remansoPc) },
  ],
  playlists: [
    {
      username: 'qa_ana', name: 'Tabela track_key', createdAt: '2026-11-05T10:00:00.000Z',
      items: table.cases.map((c) => ({ title: c.title, artistName: c.artist, albumTitle: `Caso ${c.id}`, durationMs: 180000 })),
    },
    {
      username: 'qa_bia', name: 'Domingo de Teste', createdAt: '2026-11-06T10:00:00.000Z',
      items: [snap(ponteHd), snap(correntezaPc), ausente, snap(correntezaPc)],
    },
    { username: 'qa_bia', name: 'Playlist Vazia', createdAt: '2026-11-07T10:00:00.000Z', items: [] },
    { username: 'qa_fantasma', name: 'Não deve entrar', createdAt: '2026-11-08T10:00:00.000Z', items: [snap(remansoPc)] },
  ],
  plays: [
    { username: 'qa_ana', startedAt: '2026-11-10T20:00:00.000Z', playedMs: 183000, source: 'album', ...snap(correntezaPc) },
    { username: 'qa_ana', startedAt: '2026-11-10T20:03:00.000Z', playedMs: 4000, source: 'search', ...ausente },
    { username: 'qa_bia', startedAt: '2026-11-11T08:00:00.000Z', playedMs: 0, source: 'playlist', ...snap(ondaPc) },
    { username: 'qa_fantasma', startedAt: '2026-11-12T08:00:00.000Z', playedMs: 1000, source: 'album', ...snap(remansoPc) },
  ],
};
// O que o teste espera da importação (perfis qa_ana e qa_bia existem; qa_fantasma é pulado).
// Fica em arquivo separado para o corpo enviado não ter campos fora do formato.
const real = (u) => u !== 'qa_fantasma';
writeFileSync(join(HERE, 'mvp-export.json'), `${JSON.stringify(exp, null, 2)}\n`);
const expected = {
  imported: {
    favorites: exp.favorites.filter((f) => real(f.username)).length,
    playlists: exp.playlists.filter((p) => real(p.username)).length,
    playlistItems: exp.playlists.filter((p) => real(p.username)).reduce((n, p) => n + p.items.length, 0),
    plays: exp.plays.filter((p) => real(p.username)).length,
  },
  skippedUsers: ['qa_fantasma'],
};
writeFileSync(join(HERE, 'mvp-export.expected.json'), `${JSON.stringify(expected, null, 2)}\n`);
console.log(`TRACK_KEY.md: ${table.cases.length} casos; mvp-export.json: ${JSON.stringify(expected)}`);
