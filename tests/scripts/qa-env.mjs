#!/usr/bin/env node
// Ambiente isolado do QA, v2 (SQLite): API 8081, Vite 5174 (os devs usam 8090/5173). Sem Docker, sem Postgres.
// Rode com o dev-env carregado (. ..\watersong\scripts\dev-env.ps1, da raiz do worktree).
//
//   node scripts/qa-env.mjs src [ref]            # exporta o código de um commit (padrão: main) para tests/.work/src/<ref>
//   node scripts/qa-env.mjs up [--ref main] [--source <pasta>] [--no-web] [--web-mock] [--only-pc]
//   node scripts/qa-env.mjs restart-api          # mesmo banco (teste "a sessão sobrevive ao reinício")
//   node scripts/qa-env.mjs down | status
//
// - O código testado vem de "git archive <ref>" dentro de tests/.work/src: não toca nos outros worktrees.
// - Dados do app (SQLite, capas, logs): tests/.work/data (apagado a cada up).
// - Pastas de música: cópias das fixtures em tests/.work/roots/pc e tests/.work/roots/hd. Os testes de
//   pasta offline renomeiam tests/.work/roots/hd e devolvem o nome no fim.
// - WATERSONG_FAKE_SYSTEM=true: registro, seletor de pasta e bandeja falsos (nada no Windows real).
// - Credenciais dos 2 perfis de teste: tests/.env.qa (gerado na 1ª vez, fora do git).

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
const PORTS = { api: 8081, web: 5174 };
const ROOTS ={ pc: join(WORK, 'roots', 'pc'), hd: join(WORK, 'roots', 'hd') };
const isWin = process.platform === 'win32';

const [cmd = 'status', ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(`--${name}`);
const opt = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };

function log(msg) { console.log(`[qa-env] ${msg}`); }
function sh(command, cwd = REPO, inherit = false) {
  return execSync(command, { cwd, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8', windowsHide: true });
}
function guardWorkspace() {
  const ws = resolve(REPO, '..');
  if (!/[\\/]Desktop[\\/]workspace$/i.test(ws)) throw new Error(`worktree fora do workspace (${ws})`);
  if (!process.env.WATERSONG_DATA_DIR || !process.env.MAVEN_OPTS) {
    throw new Error('carregue o dev-env antes: . ..\\watersong\\scripts\\dev-env.ps1 (da raiz do worktree)');
  }
}

function loadEnv() {
  const defaults = {
    WS_API_URL: `http://localhost:${PORTS.api}`,
    WS_WEB_URL: `http://localhost:${PORTS.web}`,
    WS_USER0: 'qa_ana', WS_NAME0: 'Ana QA',
    WS_USER1: 'qa_bia', WS_NAME1: 'Bia QA',
  };
  const cur = existsSync(ENV_FILE) ? Object.fromEntries(readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])) : {};
  const pw = () => randomBytes(9).toString('base64url');
  const env = { ...defaults, ...cur };
  env.WS_PASS0 ??= pw();
  env.WS_PASS1 ??= pw();
  delete env.WS_LIBRARY_ROOT; // v1: uma pasta só
  writeFileSync(ENV_FILE, ['# Gerado por scripts/qa-env.mjs. Só para o ambiente de QA local; não versionar.',
    ...Object.entries(env).map(([k, v]) => `${k}=${v}`), ''].join('\n'));
  return env;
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
 * No Windows, via WMI (Win32_Process.Create), fora do job object do terminal/agente;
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
  // O processo novo não herda o dev-env: repassa caches/temp do workspace.
  const inherited = Object.fromEntries(['MAVEN_OPTS', 'npm_config_cache', 'PLAYWRIGHT_BROWSERS_PATH', 'TEMP', 'TMP', 'JAVA_TOOL_OPTIONS', 'PATH', 'JAVA_HOME']
    .filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  writeFileSync(launcher, [
    '@echo off',
    'chcp 65001 >nul',
    ...Object.entries({ ...inherited, ...vars }).map(([k, v]) => `set "${k}=${v}"`),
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

/** Exporta o código de um commit para tests/.work/src/<ref> (git archive: só leitura do repositório). */
function exportSource(ref = 'main') {
  const commit = sh(`git rev-parse --short ${ref}`).trim();
  const dir = join(WORK, 'src', ref.replace(/[^\w.-]+/g, '_'));
  const stamp = join(dir, '.qa-commit');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === commit) { log(`código ${ref} @ ${commit} já exportado`); return { dir, commit }; }
  // Mantém node_modules do web (npm ci demora) se já existir.
  const keep = join(dir, 'apps', 'web', 'node_modules');
  const parked = join(WORK, 'src', `.node_modules-${process.pid}`);
  if (existsSync(keep)) cpSync(keep, parked, { recursive: true });
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const tar = join(WORK, 'src', `${commit}.tar`);
  sh(`git archive --format=tar -o "${tar}" ${ref}`);
  sh(`tar -xf "${tar}" -C "${dir}"`);
  rmSync(tar, { force: true });
  if (existsSync(parked)) { cpSync(parked, keep, { recursive: true }); rmSync(parked, { recursive: true, force: true }); }
  writeFileSync(stamp, `${commit}\n`);
  log(`código ${ref} @ ${commit} em ${dir}`);
  return { dir, commit };
}

function resetRoots(onlyPc) {
  rmSync(join(WORK, 'roots'), { recursive: true, force: true });
  cpSync(join(TESTS, 'fixtures', 'library'), ROOTS.pc, { recursive: true });
  if (!onlyPc) cpSync(join(TESTS, 'fixtures', 'library-hd'), ROOTS.hd, { recursive: true });
}

function apiVars(env, state) {
  return {
    SERVER_PORT: String(PORTS.api),
    WATERSONG_PORT: String(PORTS.api),
    WATERSONG_DATA_DIR: join(WORK, 'data'),
    WATERSONG_FAKE_SYSTEM: 'true',
    WATERSONG_SECURE_COOKIE: 'false',
    WATERSONG_USERS_0_USERNAME: env.WS_USER0, WATERSONG_USERS_0_PASSWORD: env.WS_PASS0, WATERSONG_USERS_0_DISPLAY_NAME: env.WS_NAME0,
    WATERSONG_USERS_1_USERNAME: env.WS_USER1, WATERSONG_USERS_1_PASSWORD: env.WS_PASS1, WATERSONG_USERS_1_DISPLAY_NAME: env.WS_NAME1,
    ...(state.profile ? { SPRING_PROFILES_ACTIVE: state.profile } : {}),
  };
}

async function up() {
  guardWorkspace();
  const env = loadEnv();
  await down(true);
  const src = opt('source') ? { dir: resolve(opt('source')), commit: sh('git rev-parse --short HEAD', resolve(opt('source'))).trim() } : exportSource(opt('ref') ?? 'main');
  const state = { source: src.dir, commit: src.commit, ref: opt('ref') ?? (opt('source') ? null : 'main'), profile: opt('profile') ?? null };
  log(`código: ${state.source} @ ${state.commit}`);

  rmSync(join(WORK, 'data'), { recursive: true, force: true });
  mkdirSync(join(WORK, 'data'), { recursive: true });
  resetRoots(flag('only-pc'));

  if (!flag('no-api')) {
    const api = join(state.source, 'apps', 'api');
    log('build da API (mvnw package -DskipTests)…');
    sh(`"${join(api, isWin ? 'mvnw.cmd' : 'mvnw')}" -q -DskipTests package`, api, true);
    await startApi(env, state);
    await registerRoots(env, flag('only-pc') ? ['pc'] : ['pc', 'hd']);
  }

  if (!flag('no-web')) {
    const web = join(state.source, 'apps', 'web');
    if (!existsSync(join(web, 'node_modules'))) { log('npm ci (web)…'); sh('npm ci --no-audit --no-fund', web, true); }
    writeFileSync(join(WORK, 'web.log'), '');
    state.webPid = launchDetached('web', web,
      [process.execPath, join(web, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORTS.web), '--strictPort'],
      { VITE_API_PROXY: `http://localhost:${PORTS.api}`, ...(flag('web-mock') ? { VITE_MOCK: 'true' } : {}) });
    state.webMock = flag('web-mock');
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
  state.apiPid = launchDetached('api', api, ['java', '-jar', join(api, 'target', jar)], apiVars(env, state));
  writeState(state);
  await waitHttp(`http://localhost:${PORTS.api}/api/me`, 'API');
}

/** Cadastra as pastas de teste por POST /api/settings/roots (rota local, com sessão) e espera o scan. */
async function registerRoots(env, which) {
  const base = `http://localhost:${PORTS.api}`;
  const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: env.WS_USER0, password: env.WS_PASS0 }) });
  if (login.status !== 200) { log(`AVISO: login do seed falhou (${login.status}); pastas não cadastradas`); return; }
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const h = { Cookie: cookie, 'Content-Type': 'application/json' };
  const existing = await fetch(`${base}/api/settings/roots`, { headers: h });
  if (existing.status !== 200) { log(`AVISO: GET /api/settings/roots → ${existing.status}; este commit ainda não tem a tarefa 4. Pastas não cadastradas`); return; }
  const have = (await existing.json()).map((r) => r.path.toLowerCase());
  for (const key of which) {
    if (have.includes(ROOTS[key].toLowerCase())) continue;
    const res = await fetch(`${base}/api/settings/roots`, { method: 'POST', headers: h, body: JSON.stringify({ path: ROOTS[key], label: key === 'pc' ? 'PC' : 'HD externo' }) });
    log(`pasta ${key}: POST /api/settings/roots → ${res.status}`);
    // um scan por vez: espera este terminar antes do próximo cadastro
    for (let i = 0; i < 200; i++) {
      const s = await (await fetch(`${base}/api/library/scan/status`, { headers: h })).json();
      if (s.state !== 'running') break;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  const s = await (await fetch(`${base}/api/library/scan/status`, { headers: h })).json();
  log(`scan: ${JSON.stringify(s)}`);
}

/** Reinicia só a API (mesmo banco): usado no teste "a sessão sobrevive ao reinício". */
async function restartApi() {
  guardWorkspace();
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
  writeState({});
  if (!quiet) log('ambiente derrubado');
}

function status() {
  log(JSON.stringify(readState()));
}

try {
  if (cmd === 'src') exportSource(rest[0] ?? 'main');
  else if (cmd === 'up') await up();
  else if (cmd === 'restart-api') await restartApi();
  else if (cmd === 'down') await down();
  else status();
} catch (e) {
  console.error(`[qa-env] ERRO: ${e.message}`);
  process.exit(1);
}
