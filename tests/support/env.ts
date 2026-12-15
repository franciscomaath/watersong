import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = join(dirname(fileURLToPath(import.meta.url)), '..');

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
  libraryRoot: e.WS_LIBRARY_ROOT ?? join(TESTS, '.work', 'library'),
  users: [
    { username: e.WS_USER0 ?? 'qa_ana', password: e.WS_PASS0 ?? '', displayName: e.WS_NAME0 ?? 'Ana QA' },
    { username: e.WS_USER1 ?? 'qa_bia', password: e.WS_PASS1 ?? '', displayName: e.WS_NAME1 ?? 'Bia QA' },
  ] as const,
};

export type Manifest = {
  albums: { title: string; artist: string; year: number; genre: string; cover: 'embedded' | 'folder' | null; dir: string; trackCount: number }[];
  tracks: {
    relPath: string; title: string; artist: string; albumArtist: string; album: string; year: number | null; genre: string | null;
    trackNo: number | null; discNo: number | null; format: 'mp3' | 'flac'; bitrateKbps: number | null; sampleRate: number;
    bitDepth: number | null; nominalDurationMs: number; probedDurationMs: number; fileSize: number; silence: boolean;
    embeddedCover: boolean; tagged: boolean;
  }[];
  ignoredFiles: string[];
};

export const manifest: Manifest = JSON.parse(readFileSync(join(TESTS, 'fixtures', 'expected.json'), 'utf8'));
