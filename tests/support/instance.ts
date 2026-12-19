// Uma API extra, do zero (banco novo, sem seed de perfis), para testar a primeira execução (setup)
// sem estragar o ambiente principal do qa-env. Usa o mesmo jar que o qa-env construiu.
// Dados em tests/.work/inst-<nome>; WATERSONG_FAKE_SYSTEM=true (nada no registro nem na bandeja reais).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { TESTS_DIR } from './env';

export type Instance = { url: string; dataDir: string; stop: () => void };

export async function startFreshInstance(name: string, port: number, extraEnv: Record<string, string> = {}): Promise<Instance> {
  const stateFile = join(TESTS_DIR, '.work', 'state.json');
  if (!existsSync(stateFile)) throw new Error('rode "node scripts/qa-env.mjs up" antes (falta o jar)');
  const { source } = JSON.parse(readFileSync(stateFile, 'utf8'));
  const target = join(source, 'apps', 'api', 'target');
  const jar = readdirSync(target).find((f) => f.endsWith('.jar') && !f.endsWith('-plain.jar'));
  if (!jar) throw new Error(`jar não encontrado em ${target}`);

  const dataDir = join(TESTS_DIR, '.work', `inst-${name}`);
  rmSync(dataDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
  const out = openSync(join(TESTS_DIR, '.work', `inst-${name}.log`), 'w');
  const env: Record<string, string> = { ...(process.env as Record<string, string>) };
  for (const k of Object.keys(env)) if (k.startsWith('WATERSONG_USERS_')) delete env[k];
  const child: ChildProcess = spawn('java', ['-jar', join(target, jar)], {
    cwd: dataDir,
    stdio: ['ignore', out, out],
    windowsHide: true,
    env: {
      ...env,
      SERVER_PORT: String(port), WATERSONG_PORT: String(port),
      WATERSONG_DATA_DIR: dataDir, WATERSONG_FAKE_SYSTEM: 'true', WATERSONG_SECURE_COOKIE: 'false',
      ...extraEnv,
    },
  });
  const stop = () => {
    if (child.pid && child.exitCode === null) {
      try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { child.kill(); }
    }
  };
  const url = `http://localhost:${port}`;
  const end = Date.now() + 120_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`instância ${name} saiu com código ${child.exitCode}; veja tests/.work/inst-${name}.log`);
    try { await fetch(`${url}/api/me`); break; } catch { /* subindo */ }
    if (Date.now() > end) { stop(); throw new Error(`instância ${name} não subiu em 120 s`); }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { url, dataDir, stop };
}
