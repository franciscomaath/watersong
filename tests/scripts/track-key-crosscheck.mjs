#!/usr/bin/env node
// Confere a tabela de casos (fixtures/track-key-cases.json) contra o TrackKey.java de um commit,
// sem subir a API: extrai o arquivo do git para tests/.work/trackkey/, compila com javac e roda.
//
//   node scripts/track-key-crosscheck.mjs [ref]      (padrão: main; ex.: feat/api, 5efde90)
//
// Saída: um relatório no terminal e tests/.work/trackkey/report.json. Código 1 se algum caso
// não ambíguo diverge (os ⚠️ só aparecem como aviso).

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(TESTS, '..');
const OUT = join(TESTS, '.work', 'trackkey');
const ref = process.argv[2] ?? 'main';
const SRC = 'apps/api/src/main/java/com/watersong/library/TrackKey.java';
const sha1 = (s) => createHash('sha1').update(s, 'utf8').digest('hex');

let java;
try {
  java = execFileSync('git', ['show', `${ref}:${SRC}`], { cwd: REPO, encoding: 'utf8' });
} catch {
  console.error(`[track-key] ${ref} não tem ${SRC} (a tarefa 3 ainda não está nesse commit)`);
  process.exit(2);
}
const commit = execFileSync('git', ['rev-parse', '--short', ref], { cwd: REPO, encoding: 'utf8' }).trim();

rmSync(OUT, { recursive: true, force: true });
const pkgDir = join(OUT, 'src', 'com', 'watersong', 'library');
mkdirSync(pkgDir, { recursive: true });
writeFileSync(join(pkgDir, 'TrackKey.java'), java);
// Executor: lê "artista\ttítulo" em UTF-8 e imprime "norm\tsha1".
writeFileSync(join(pkgDir, 'QaTrackKeyRunner.java'), `package com.watersong.library;
import java.io.*; import java.nio.charset.StandardCharsets;
public class QaTrackKeyRunner {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(new FileInputStream(a[0]), StandardCharsets.UTF_8));
    PrintStream out = new PrintStream(new FileOutputStream(a[1]), true, StandardCharsets.UTF_8);
    for (String l; (l = in.readLine()) != null; ) {
      String[] p = l.split("\\t", -1);
      out.println(TrackKey.principalArtist(p[0]) + "|" + TrackKey.normalizeTitle(p[1]) + "\\t" + TrackKey.of(p[0], p[1]));
    }
  }
}
`);
const cases = JSON.parse(readFileSync(join(TESTS, 'fixtures', 'track-key-cases.json'), 'utf8')).cases;
const fixtureTracks = ['expected.json', 'expected-hd.json']
  .flatMap((f) => JSON.parse(readFileSync(join(TESTS, 'fixtures', f), 'utf8')).tracks)
  .filter((t) => t.trackKeyNorm)
  .map((t) => ({ id: t.relPath, artist: t.artist, title: t.title, expected: t.trackKeyNorm }));
const all = [...cases, ...fixtureTracks];
writeFileSync(join(OUT, 'in.tsv'), all.map((c) => `${c.artist}\t${c.title}`).join('\n') + '\n');

const classes = join(OUT, 'classes');
execFileSync('javac', ['-encoding', 'UTF-8', '-d', classes, join(pkgDir, 'TrackKey.java'), join(pkgDir, 'QaTrackKeyRunner.java')], { stdio: 'inherit' });
execFileSync('java', ['-cp', classes, 'com.watersong.library.QaTrackKeyRunner', join(OUT, 'in.tsv'), join(OUT, 'out.tsv')], { stdio: 'inherit' });
const got = readFileSync(join(OUT, 'out.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));

const report = all.map((c, i) => {
  const [norm, key] = got[i];
  return { id: c.id, artist: c.artist, title: c.title, expected: c.expected, got: norm, ok: key === sha1(c.expected), ambiguous: !!c.ambiguous, shaConsistent: key === sha1(norm) };
});
// Grupos: mesmo grupo → mesma chave; grupos diferentes → chaves diferentes.
const groupProblems = [];
const keyOf = new Map(report.map((r, i) => [r.id, got[i][1]]));
const byGroup = new Map();
for (const c of cases) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
const groupKey = new Map();
for (const [g, list] of byGroup) {
  const keys = new Set(list.filter((c) => !c.ambiguous).map((c) => keyOf.get(c.id)));
  if (keys.size > 1) groupProblems.push(`grupo ${g}: ${keys.size} chaves diferentes`);
  if (keys.size) groupKey.set(g, [...keys][0]); // grupo só com casos ⚠️: fica de fora
}
const seen = new Map();
for (const [g, k] of groupKey) {
  if (seen.has(k)) groupProblems.push(`grupos ${seen.get(k)} e ${g} deram a mesma chave`);
  seen.set(k, g);
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify({ ref, commit, report, groupProblems }, null, 2));
const fails = report.filter((r) => !r.ok && !r.ambiguous);
const warns = report.filter((r) => !r.ok && r.ambiguous);
console.log(`[track-key] ${ref} @ ${commit}: ${report.length} casos, ${report.length - fails.length - warns.length} iguais, ${fails.length} divergentes, ${warns.length} ambíguos divergentes`);
for (const r of fails) console.log(`  ❌ ${r.id}: "${r.artist}" / "${r.title}" → esperado "${r.expected}", código "${r.got}"`);
for (const r of warns) console.log(`  ⚠️ ${r.id}: "${r.artist}" / "${r.title}" → leitura do QA "${r.expected}", código "${r.got}"`);
for (const r of report.filter((x) => !x.shaConsistent)) console.log(`  ❌ ${r.id}: SHA-1 do código não bate com o texto normalizado`);
for (const p of groupProblems) console.log(`  ❌ ${p}`);
process.exit(fails.length || groupProblems.length ? 1 : 0);
