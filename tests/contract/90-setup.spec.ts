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
    // §3.8 (2026-12-20): pin opcional, null/ausente = sem PIN; senão exatamente 4 dígitos.
    { username: 'francisco.qa', displayName: 'Francisco QA', pin: '1234' as string | null },
    { username: 'pai_qa', displayName: 'Pai QA', pin: null as string | null },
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
  ['3 perfis', { ...good, profiles: [...good.profiles, { username: 'tres_qa', displayName: 'Três', pin: null }] }, 'profiles'],
  ['username com maiúscula', { ...good, profiles: [{ ...good.profiles[0], username: 'Francisco' }] }, 'profiles[0].username'],
  ['username curto', { ...good, profiles: [{ ...good.profiles[0], username: 'ab' }] }, 'profiles[0].username'],
  ['username longo (33)', { ...good, profiles: [{ ...good.profiles[0], username: 'a'.repeat(33) }] }, 'profiles[0].username'],
  ['username com espaço', { ...good, profiles: [{ ...good.profiles[0], username: 'fran cisco' }] }, 'profiles[0].username'],
  ['username com acento', { ...good, profiles: [{ ...good.profiles[0], username: 'joão' }] }, 'profiles[0].username'],
  ['usernames repetidos', { ...good, profiles: [good.profiles[0], { ...good.profiles[1], username: good.profiles[0].username }] }, 'profiles[1].username'],
  ['PIN com 3 dígitos', { ...good, profiles: [{ ...good.profiles[0], pin: '123' }] }, 'profiles[0].pin'],
  ['PIN com 5 dígitos', { ...good, profiles: [{ ...good.profiles[0], pin: '12345' }] }, 'profiles[0].pin'],
  ['PIN com letra', { ...good, profiles: [good.profiles[0], { ...good.profiles[1], pin: '12a4' }] }, 'profiles[1].pin'],
  ['PIN vazio', { ...good, profiles: [{ ...good.profiles[0], pin: '' }] }, 'profiles[0].pin'],
  // sem pastas de propósito: se a API aceitar o número (BUG-021), o setup não conclui e os testes seguintes rodam
  ['PIN número (BUG-021)', { roots: [], profiles: [{ ...good.profiles[0], pin: 1234 }] }, 'profiles[0].pin'],
] as const) {
  test(`POST /api/setup ${label} → 400 com errors["${key}"]; nada é criado`, async () => {
    // falha esperada enquanto o BUG-021 estiver aberto; quando corrigirem, o Playwright avisa ("passou sem esperar") e esta linha sai
    test.fail(label.includes('BUG-021'), 'BUG-021: setup aceita pin numérico (o PUT …/pin recusa)');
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
  // também valida: pin ausente e pin "0000" são aceitos
  const res = await ctx.post('/api/setup', { data: { roots: [], profiles: [{ username: 'a.b', displayName: 'A' }, { username: `${'a'.repeat(30)}_-`, displayName: 'B', pin: '0000' }] } });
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
  const profiles: { id: string; username: string; hasPin: boolean }[] = await (await anonCtx.get('/api/auth/profiles')).json();
  expect(profiles.map((p) => [p.username, p.hasPin])).toEqual([['francisco.qa', true], ['pai_qa', false]]);
  // pick sem sessão depois do setup → 401
  expect((await anonCtx.post('/api/settings/roots/pick')).status()).toBe(401);
  // o PIN do assistente vale no remoto; o perfil sem PIN entra direto
  const remote = { 'Tailscale-User-Login': 'x@example.com' };
  const [fran, pai] = profiles;
  expect((await anonCtx.post('/api/auth/select', { data: { userId: fran.id }, headers: remote })).status(), 'remoto sem PIN').toBe(401);
  expect((await anonCtx.post('/api/auth/select', { data: { userId: fran.id, pin: '9999' }, headers: remote })).status(), 'remoto PIN errado').toBe(401);
  const ok = await anonCtx.post('/api/auth/select', { data: { userId: fran.id, pin: '1234' }, headers: remote });
  expect(ok.status(), await ok.text()).toBe(200);
  expect((await ok.json()).localAccess).toBe(false);
  const paiRemote = await anonCtx.post('/api/auth/select', { data: { userId: pai.id }, headers: remote });
  expect(paiRemote.status(), await paiRemote.text()).toBe(200);
  // local: nunca pede PIN
  expect((await anonCtx.post('/api/auth/select', { data: { userId: fran.id } })).status()).toBe(200);
  await anonCtx.dispose();
});
