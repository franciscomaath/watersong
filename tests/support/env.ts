import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TESTS_DIR = TESTS;

/** Lê tests/.env.qa (gerado por scripts/qa-env.mjs); variáveis de ambiente têm prioridade. */
function load(): Record<string, string> {
  const file = join(TESTS, '.env.qa');
  const fromFile = existsSync(file)
    ? Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
    : {};
  return { ...fromFile, ...(process.env as Record<string, string>) };
}

const e = load();

export const env = {
  apiUrl: e.WS_API_URL ?? 'http://localhost:8081',
  webUrl: e.WS_WEB_URL ?? 'http://localhost:5174',
  /** Pastas cadastradas pelo qa-env (cópias das fixtures; os testes de offline renomeiam a do HD). */
  roots: {
    pc: e.WS_ROOT_PC ?? join(TESTS, '.work', 'roots', 'pc'),
    hd: e.WS_ROOT_HD ?? join(TESTS, '.work', 'roots', 'hd'),
  },
  /** Mantido para os testes do MVP que mexem só na pasta do PC. */
  get libraryRoot() { return this.roots.pc; },
  /**
   * Perfis de teste (contrato §3.1, decisão de 2026-12-20: sem senha, PIN opcional de 4 dígitos).
   * Ana tem PIN (WS_PIN0, gerado pelo qa-env); Bia não tem: assim os dois casos remotos ficam cobertos.
   */
  users: [
    { username: e.WS_USER0 ?? 'qa_ana', pin: (e.WS_PIN0 || null) as string | null, displayName: e.WS_NAME0 ?? 'Ana QA' },
    { username: e.WS_USER1 ?? 'qa_bia', pin: (e.WS_PIN1 || null) as string | null, displayName: e.WS_NAME1 ?? 'Bia QA' },
  ] as const,
};

export type RootKey = 'pc' | 'hd';
export type ManifestTrack = {
  relPath: string; title: string; artist: string; albumArtist: string; album: string; year: number | null; genre: string | null;
  trackNo: number | null; discNo: number | null; format: 'mp3' | 'flac'; bitrateKbps: number | null; sampleRate: number;
  bitDepth: number | null; nominalDurationMs: number; probedDurationMs: number; fileSize: number; silence: boolean;
  embeddedCover: boolean; tagged: boolean; trackKeyNorm: string | null;
  /** Acrescentado aqui: pasta de origem. */
  root: RootKey;
};
export type Manifest = {
  label: string;
  albums: { title: string; artist: string; year: number; genre: string; cover: 'embedded' | 'folder' | 'cover' | null; dir: string; trackCount: number }[];
  tracks: ManifestTrack[];
  ignoredFiles: string[];
};

function read(file: string, root: RootKey): Manifest {
  const m = JSON.parse(readFileSync(join(TESTS, 'fixtures', file), 'utf8'));
  return { ...m, tracks: m.tracks.map((t: ManifestTrack) => ({ ...t, root })) };
}

/** Pasta do PC: o conteúdo do MVP (13 faixas), igual ao usado pelos testes do Dev Back. */
export const manifestPc = read('expected.json', 'pc');
/** Pasta do HD externo: 10 faixas (FLAC/MP3 com a mesma chave do PC, remaster, feat., ao vivo, &). */
export const manifestHd = read('expected-hd.json', 'hd');
/** As duas pastas online. */
export const manifestAll: Manifest = {
  label: 'PC + HD',
  albums: [...manifestPc.albums, ...manifestHd.albums],
  tracks: [...manifestPc.tracks, ...manifestHd.tracks],
  ignoredFiles: [...manifestPc.ignoredFiles, ...manifestHd.ignoredFiles],
};
/** Compatibilidade com os testes do MVP: o catálogo inteiro com as duas pastas online. */
export const manifest = manifestAll;

export const sha1 = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex');
export const keyOf = (t: ManifestTrack) => (t.trackKeyNorm ? sha1(t.trackKeyNorm) : null);
