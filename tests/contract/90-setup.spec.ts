// Contrato v2 §3.8: primeira execução (assistente). Critério 1 (parte automatizável): o app novo, sem
// perfis, mostra o assistente (GET /api/setup/state → completed false). Roda numa API extra do zero
// (porta 8082, banco em tests/.work/inst-setup, sem seed), com o mesmo jar do qa-env.
import { join } from 'node:path';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { startFreshInstance, type Instance } from '../support/instance';
import { TESTS_DIR } from '../support/env';

test.describe.configure({ mode: 'serial' });
test.setTimeout(180_000);

let inst: Instance;
let ctx: APIRequestContext;
const PC = join(TESTS_DIR, 'fixtures', 'library'); // só leitura: o scan não escreve na pasta
const HD = join(TESTS_DIR, 'fixtures', 'library-hd');
const good = {
  roots: [{ path: PC, label: 'PC' }, { path: HD, label: null }],
  profiles: [
    { username: 'francisco.qa', displayName: 'Francisco QA', password: 'senha123' },
    { username: 'pai_qa', displayName: 'Pai QA', password: 'senha456' },
  ],
};

test.beforeAll(async () => {
  inst = await startFreshInstance('setup', 8082);
  ctx = await request.newContext({ baseURL: inst.url });
});
test.afterAll(async () => { await ctx?.dispose(); inst?.stop(); });

test('app novo: setup/state completed false, sem pastas nem perfis', async () => {
  const res = await ctx.get('/api/setup/state');
  expect(res.status(), await res.text()).toBe(200);
  expect(await res.json()).toEqual({ completed: false, hasRoots: false, hasProfiles: false });
});

test('app novo: sem perfis no seletor; rotas comuns continuam exigindo sessão', async () => {
  const p = await ctx.get('/api/auth/profiles');
  expect(p.status()).toBe(200);
  expect(await p.json()).toEqual([]);
  expect((await ctx.get('/api/tracks')).status()).toBe(401);
  expect((await ctx.get('/api/settings/roots')).status()).toBe(401);
});

test('pelo Tailscale, mesmo no app novo: setup → 403', async () => {
  const r = await ctx.get('/api/setup/state', { headers: { 'Tailscale-User-Login': 'x@example.com' } });
  expect(r.status()).toBe(403);
  const p = await ctx.post('/api/setup', { data: good, headers: { 'X-Forwarded-For': '100.101.102.103' } });
  expect(p.status()).toBe(403);
});

test('durante a primeira execução, pick funciona sem sessão (503 em teste, ou o seletor falso)', async () => {
  const r = await ctx.post('/api/settings/roots/pick');
  expect([200, 204, 503], await r.text()).toContain(r.status());
});

for (const [label, data, key] of [
  ['sem pastas', { ...good, roots: [] }, 'roots'],
  ['pasta inexistente', { ...good, roots: [{ path: join(TESTS_DIR, '.work', 'nao-existe'), label: null }] }, 'roots[0].path'],
  ['pasta relativa', { ...good, roots: [{ path: 'musicas', label: null }] }, 'roots[0].path'],
  ['pasta dentro da outra', { ...good, roots: [{ path: PC, label: null }, { path: join(PC, 'João Teste'), label: null }] }, 'roots[1].path'],
  ['sem perfis', { ...good, profiles: [] }, 'profiles'],
  ['3 perfis', { ...good, profiles: [...good.profiles, { username: 'tres_qa', displayName: 'Três', password: 'senha789' }] }, 'profiles'],
  ['username com maiúscula', { ...good, profiles: [{ ...good.profiles[0], username: 'Francisco' }] }, 'profiles[0].username'],
  ['username curto', { ...good, profiles: [{ ...good.profiles[0], username: 'ab' }] }, 'profiles[0].username'],
  ['username longo (33)', { ...good, profiles: [{ ...good.profiles[0], username: 'a'.repeat(33) }] }, 'profiles[0].username'],
  ['username com espaço', { ...good, profiles: [{ ...good.profiles[0], username: 'fran cisco' }] }, 'profiles[0].username'],
  ['username com acento', { ...good, profiles: [{ ...good.profiles[0], username: 'joão' }] }, 'profiles[0].username'],
  ['usernames repetidos', { ...good, profiles: [good.profiles[0], { ...good.profiles[1], username: good.profiles[0].username }] }, 'profiles[1].username'],
  ['senha com 5', { ...good, profiles: [{ ...good.profiles[0], password: '12345' }] }, 'profiles[0].password'],
  ['segundo perfil sem senha', { ...good, profiles: [good.profiles[0], { ...good.profiles[1], password: '' }] }, 'profiles[1].password'],
] as const) {
  test(`POST /api/setup ${label} → 400 com errors["${key}"]; nada é criado`, async () => {
    const res = await ctx.post('/api/setup', { data });
    expect(res.status(), await res.text()).toBe(400);
    const body = await res.json();
    expect(body.errors, JSON.stringify(body)).toBeTruthy();
    expect.soft(Object.keys(body.errors), `chave do erro (${JSON.stringify(body.errors)})`).toContain(key);
    expect(await (await ctx.get('/api/setup/state')).json()).toEqual({ completed: false, hasRoots: false, hasProfiles: false });
  });
}

test('limites válidos do username: 3 e 32 caracteres, com . _ -', async () => {
  // validação só: o corpo tem outro erro (sem pastas) para não concluir o setup
  const res = await ctx.post('/api/setup', { data: { roots: [], profiles: [{ username: 'a.b', displayName: 'A', password: 'senha1' }, { username: `${'a'.repeat(30)}_-`, displayName: 'B', password: 'senha2' }] } });
  const body = await res.json();
  expect(Object.keys(body.errors ?? {}).filter((k) => k.startsWith('profiles')), JSON.stringify(body.errors)).toEqual([]);
});

test('POST /api/setup certo → 202 {user, scan}, sessão do 1º perfil, scan das duas pastas', async () => {
  const res = await ctx.post('/api/setup', { data: good });
  expect(res.status(), await res.text()).toBe(202);
  const body = await res.json();
  expect(body.user).toMatchObject({ username: 'francisco.qa', displayName: 'Francisco QA', localAccess: true });
  expect(body.scan).toHaveProperty('state');
  const me = await ctx.get('/api/me');
  expect(me.status(), 'setup inicia a sessão do 1º perfil').toBe(200);
  expect((await me.json()).username).toBe('francisco.qa');
  for (let i = 0; i < 200; i++) {
    const s = await (await ctx.get('/api/library/scan/status')).json();
    if (s.state !== 'running') { expect(s.errors).toBe(0); break; }
    await new Promise((r) => setTimeout(r, 300));
  }
  const total = (await (await ctx.get('/api/tracks?size=1')).json()).total;
  expect(total, 'faixas das duas pastas').toBe(23);
  const rootsList = await (await ctx.get('/api/settings/roots')).json();
  expect(rootsList.map((r: { label: string }) => r.label)).toEqual(['PC', 'library-hd']);
});

test('depois: completed true; segundo POST /api/setup → 409; seletor com os 2 perfis', async () => {
  expect(await (await ctx.get('/api/setup/state')).json()).toEqual({ completed: true, hasRoots: true, hasProfiles: true });
  expect((await ctx.post('/api/setup', { data: good })).status()).toBe(409);
  const anonCtx = await request.newContext({ baseURL: inst.url });
  expect((await anonCtx.get('/api/setup/state')).status(), 'setup/state continua aberto (local)').toBe(200);
  const profiles = await (await anonCtx.get('/api/auth/profiles')).json();
  expect(profiles.map((p: { username: string }) => p.username)).toEqual(['francisco.qa', 'pai_qa']);
  // pick sem sessão depois do setup → 401
  expect((await anonCtx.post('/api/settings/roots/pick')).status()).toBe(401);
  // a senha do perfil vale para o login remoto
  const login = await anonCtx.post('/api/auth/login', { data: { username: 'pai_qa', password: 'senha456' }, headers: { 'Tailscale-User-Login': 'x' } });
  expect(login.status()).toBe(200);
  expect((await login.json()).localAccess).toBe(false);
  await anonCtx.dispose();
});
