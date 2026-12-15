#!/usr/bin/env node
// Ambiente isolado do QA: Postgres 5434, API 8081, Vite 5174 (os devs usam 5433/8080/5173).
//
//   node scripts/qa-env.mjs lote feat/api feat/web   # worktree descartável ../watersong-qa-lote (branch qa/lote = main + merges)
//   node scripts/qa-env.mjs up [--source <pasta do repo>] [--profile dev] [--no-web] [--no-api]
//   node scripts/qa-env.mjs down
//   node scripts/qa-env.mjs status
//
// --source padrão: a worktree do lote, se existir; senão, a raiz desta worktree.
// Credenciais dos 2 usuários de teste: tests/.env.qa (gerado na 1ª vez, fora do git).

import { execFileSync, execSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(TESTS, '..');
const WORK = join(TESTS, '.work');
const STATE = join(WORK, 'state.json');
const ENV_FILE = join(TESTS, '.env.qa');
const LOTE_DIR = resolve(REPO, '..', 'watersong-qa-lote');
const DB_CONTAINER = 'watersong-qa-db';
const PORTS = { db: 5434, api: 8081, web: 5174 };
const isWin = process.platform === 'win32';

const [cmd = 'status', ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(`--${name}`);
const opt = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };

function log(msg) { console.log(`[qa-env] ${msg}`); }
function sh(command, cwd = REPO, inherit = false) {
  return execSync(command, { cwd, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8', windowsHide: true });
}

function loadEnv() {
  if (!existsSync(ENV_FILE)) {
    const pw = () => randomBytes(9).toString('base64url');
    writeFileSync(ENV_FILE, [
      '# Gerado por scripts/qa-env.mjs. Só para o ambiente de QA local; não versionar.',
      `WS_API_URL=http://localhost:${PORTS.api}`,
      `WS_WEB_URL=http://localhost:${PORTS.web}`,
      'WS_USER0=qa_ana', `WS_PASS0=${pw()}`, 'WS_NAME0=Ana QA',
      'WS_USER1=qa_bia', `WS_PASS1=${pw()}`, 'WS_NAME1=Bia QA',
      `WS_LIBRARY_ROOT=${join(WORK, 'library').replaceAll('\\', '/')}`,
      '',
    ].join('\n'));
    log(`criei ${ENV_FILE}`);
  }
  return Object.fromEntries(readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

function readState() { return existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}; }
function writeState(s) { mkdirSync(WORK, { recursive: true }); writeFileSync(STATE, JSON.stringify(s, null, 2)); }

function killTree(pid) {
  if (!pid) return;
  try {
    if (isWin) execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGTERM');
  } catch { /* já morreu */ }
}

/**
 * Sobe um processo que sobrevive ao terminal que chamou o script.
 * No Windows, o processo é criado via WMI (Win32_Process.Create), fora do job object do terminal/agente;
 * as variáveis vão num .cmd em tests/.work. Devolve o PID (do cmd; o taskkill /T leva o filho junto).
 */
function launchDetached(name, cwd, argv, vars) {
  const logFile = join(WORK, `${name}.log`);
  if (!isWin) {
    const out = openSync(logFile, 'a');
    const child = spawn(argv[0], argv.slice(1), { cwd, detached: true, stdio: ['ignore', out, out], env: { ...process.env, ...vars } });
    child.unref();
    return child.pid;
  }
  const q = (s) => (/[\s"&|<>^%]/.test(s) ? `"${s}"` : s);
  const launcher = join(WORK, `${name}.cmd`);
  writeFileSync(launcher, [
    '@echo off',
    'chcp 65001 >nul',
    ...Object.entries(vars).map(([k, v]) => `set "${k}=${v}"`),
    `cd /d "${cwd}"`,
    `${argv.map(q).join(' ')} >> "${logFile}" 2>&1`,
    '',
  ].join('\r\n'));
  const ps = `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'cmd.exe /c "${launcher}"'; CurrentDirectory = '${cwd}' }; if ($r.ReturnValue -ne 0) { exit 1 }; $r.ProcessId`;
  const pid = Number(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim());
  if (!pid) throw new Error(`não consegui iniciar ${name}`);
  return pid;
}

async function waitHttp(url, label, timeoutMs = 180_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { const r = await fetch(url); log(`${label} respondeu ${r.status}`); return; } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`${label} não respondeu em ${timeoutMs / 1000}s (${url}). Veja os logs em tests/.work/`);
}

function lote(branches) {
  // Sem branches: o lote é o próprio main.
  if (existsSync(LOTE_DIR)) {
    log(`removendo worktree antiga ${LOTE_DIR}`);
    try { sh(`git worktree remove --force "${LOTE_DIR}"`); } catch { rmSync(LOTE_DIR, { recursive: true, force: true }); sh('git worktree prune'); }
  }
  sh(`git worktree add -B qa/lote "${LOTE_DIR}" main`, REPO, true);
  for (const b of branches) {
    log(`merge ${b}`);
    try { sh(`git merge --no-edit --no-ff ${b}`, LOTE_DIR, true); }
    catch { sh('git merge --abort', LOTE_DIR); throw new Error(`conflito ao fazer merge de ${b} em qa/lote`); }
  }
  log(`lote pronto em ${LOTE_DIR}: ${sh('git log --oneline -1', LOTE_DIR).trim()}`);
}

async function up() {
  const env = loadEnv();
  const source = resolve(opt('source') ?? (existsSync(LOTE_DIR) ? LOTE_DIR : REPO));
  await down(true);
  const state = { source, commit: sh('git rev-parse --short HEAD', source).trim() };
  log(`código: ${source} @ ${state.commit}`);

  // Biblioteca de trabalho: cópia limpa das fixtures (os testes de scan mexem em mtime aqui).
  rmSync(join(WORK, 'library'), { recursive: true, force: true });
  rmSync(join(WORK, 'covers'), { recursive: true, force: true });
  mkdirSync(join(WORK, 'covers'), { recursive: true });
  cpSync(join(TESTS, 'fixtures', 'library'), join(WORK, 'library'), { recursive: true });

  // Banco do zero a cada up.
  sh(`docker run -d --name ${DB_CONTAINER} -p ${PORTS.db}:5432 -e POSTGRES_DB=watersong -e POSTGRES_USER=watersong -e POSTGRES_PASSWORD=watersong postgres:17-alpine`);
  for (let i = 0; ; i++) {
    try { sh(`docker exec ${DB_CONTAINER} pg_isready -U watersong -d watersong`); break; } catch {
      if (i > 40) throw new Error('Postgres do QA não ficou pronto');
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  // pg_isready responde antes do init terminar; espera o banco aceitar consultas.
  for (let i = 0; ; i++) {
    try { sh(`docker exec ${DB_CONTAINER} psql -U watersong -d watersong -c "select 1"`); break; } catch {
      if (i > 40) throw new Error('Postgres do QA não aceita consultas');
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  log(`Postgres na ${PORTS.db}`);

  if (!flag('no-api')) {
    const api = join(source, 'apps', 'api');
    log('build da API (mvnw package -DskipTests)…');
    sh(`"${join(api, isWin ? 'mvnw.cmd' : 'mvnw')}" -q -DskipTests package`, api, true);
    state.profile = opt('profile') ?? null;
    await startApi(env, state);
  }

  if (!flag('no-web')) {
    const web = join(source, 'apps', 'web');
    if (!existsSync(join(web, 'node_modules'))) { log('npm ci (web)…'); sh('npm ci --no-audit --no-fund', web, true); }
    writeFileSync(join(WORK, 'web.log'), '');
    state.webPid = launchDetached('web', web,
      [process.execPath, join(web, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORTS.web), '--strictPort'],
      { VITE_API_PROXY: `http://localhost:${PORTS.api}` });
    writeState(state);
    await waitHttp(`http://localhost:${PORTS.web}/`, 'Web');
  }
  writeState(state);
  log('ambiente pronto');
}

/** Sobe a API (jar já construído) com o ambiente do QA. */
async function startApi(env, state) {
    const api = join(state.source, 'apps', 'api');
    const jar = readdirSync(join(api, 'target')).find((f) => f.endsWith('.jar') && !f.endsWith('-plain.jar'));
    state.apiPid = launchDetached('api', api, ['java', '-jar', join(api, 'target', jar)], {
        SERVER_PORT: String(PORTS.api),
        DATABASE_URL: `jdbc:postgresql://localhost:${PORTS.db}/watersong`,
        DATABASE_USER: 'watersong', DATABASE_PASSWORD: 'watersong',
        WATERSONG_LIBRARY_ROOT: join(WORK, 'library'),
        WATERSONG_COVER_CACHE: join(WORK, 'covers'),
        WATERSONG_USERS_0_USERNAME: env.WS_USER0, WATERSONG_USERS_0_PASSWORD: env.WS_PASS0, WATERSONG_USERS_0_DISPLAY_NAME: env.WS_NAME0,
        WATERSONG_USERS_1_USERNAME: env.WS_USER1, WATERSONG_USERS_1_PASSWORD: env.WS_PASS1, WATERSONG_USERS_1_DISPLAY_NAME: env.WS_NAME1,
        WATERSONG_SECURE_COOKIE: 'false',
        ...(state.profile ? { SPRING_PROFILES_ACTIVE: state.profile } : {}),
    });
    writeState(state);
    await waitHttp(`http://localhost:${PORTS.api}/api/me`, 'API');
}

/** Reinicia só a API (mesmo banco): usado no teste "a sessão sobrevive ao reinício". */
async function restartApi() {
  const state = readState();
  if (!state.apiPid) throw new Error('API do QA não está rodando (rode up antes)');
  killTree(state.apiPid);
  for (let i = 0; i < 30; i++) {
    try { await fetch(`http://localhost:${PORTS.api}/api/me`); await new Promise((r) => setTimeout(r, 500)); } catch { break; }
  }
  log('API parada; subindo de novo');
  await startApi(loadEnv(), state);
}

async function down(quiet = false) {
  const s = readState();
  killTree(s.apiPid);
  killTree(s.webPid);
  try { sh(`docker rm -f ${DB_CONTAINER}`); } catch { /* não existia */ }
  writeState({});
  if (!quiet) log('ambiente derrubado');
}

function status() {
  const s = readState();
  log(JSON.stringify(s));
  try { log(sh(`docker ps --filter name=${DB_CONTAINER} --format "{{.Names}} {{.Status}}"`).trim() || 'db parado'); } catch { log('docker indisponível'); }
}

try {
  if (cmd === 'lote') { await down(true); lote(rest); } // a API/web rodando a partir do lote prendem a pasta
  else if (cmd === 'up') await up();
  else if (cmd === 'restart-api') await restartApi();
  else if (cmd === 'down') await down();
  else status();
} catch (e) {
  console.error(`[qa-env] ERRO: ${e.message}`);
  process.exit(1);
}
