// Contrato v2 §3.1 (decisão do Francisco, 2026-12-20): sem senha; cada perfil tem um PIN opcional de 4 dígitos.
// - GET /api/auth/profiles e POST /api/auth/select: abertos, local e remoto. profiles traz hasPin.
// - Local (§1.1): o seletor NUNCA pede PIN (o campo é ignorado) e nunca é bloqueado.
// - Remoto (cabeçalhos do §1.1 ou Host que não é local): PIN obrigatório se o perfil tem um.
//   401 "PIN incorreto" para PIN ausente ou errado; 5 errados seguidos no mesmo perfil → 429 + Retry-After por 5 min.
//   Acerto zera a contagem.
// - PUT /api/settings/profiles/{id}/pin (§3.7, só local, com sessão): define, troca ou tira (null); 204;
//   400 se não for 4 dígitos; 404 perfil inexistente; zera o bloqueio.
// Perfis de teste: Ana (env.users[0]) com PIN (WS_PIN0), Bia (env.users[1]) sem PIN.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { anon, expectProblem, listProfiles, loginAs, profileId, raw, REMOTE, setPin, UUID } from '../support/api';
import { env } from '../support/env';

// Os testes mexem no PIN e no bloqueio dos mesmos perfis: em série.
test.describe.configure({ mode: 'serial' });

const ANA = env.users[0];
const BIA = env.users[1];
const WRONG = ANA.pin === '0000' ? '9999' : '0000';
const DETAIL = 'PIN incorreto';
let anaId: string;
let biaId: string;
let local: APIRequestContext; // sessão local (Bia) para mexer nos PINs

/** Cabeçalhos do §1.1 que tornam a requisição remota (mesma lista do 01-local-only). */
const REMOTE_HEADERS: Record<string, string>[] = [
  { 'X-Forwarded-For': '100.101.102.103' },
  { 'x-forwarded-for': '127.0.0.1' },
  { 'X-Forwarded-Host': 'pc.tail1234.ts.net' },
  { 'X-Forwarded-Proto': 'https' },
  { 'X-Forwarded-Port': '443' },
  { 'X-Real-IP': '100.101.102.103' },
  { Via: '1.1 caddy' },
  { Forwarded: 'for=100.101.102.103;proto=https;host=pc.tail1234.ts.net' },
  { 'Tailscale-User-Login': 'francisco@example.com' },
  { 'TAILSCALE-USER-NAME': 'Francisco' },
  { 'tailscale-qualquer-coisa': '1' },
  { Host: 'pc.tail1234.ts.net' },
  { Host: '100.101.102.103:8090' },
];
const nameOf = (h: Record<string, string>) => Object.entries(h).map(([k, v]) => (/^host$/i.test(k) ? `Host ${v}` : k)).join('+');

/** POST /api/auth/select cru (controla Host e cabeçalhos). Devolve status, corpo e o cookie de sessão. */
async function select(userId: string, headers: Record<string, string> = {}, pin?: unknown) {
  const res = await raw('POST', '/api/auth/select', headers, pin === undefined ? { userId } : { userId, pin });
  const cookie = (res.headers['set-cookie'] ?? []).find((c) => /^SESSION=[^;]+/.test(c))?.split(';')[0];
  return { ...res, cookie };
}

function expectPinRejected(res: Awaited<ReturnType<typeof select>>, what: string) {
  expect(res.status, `${what} → ${res.body}`).toBe(401);
  expect(res.headers['content-type'] ?? '', `${what}: Content-Type`).toMatch(/application\/(problem\+)?json/);
  expect.soft(res.json().detail, `${what}: detail`).toBe(DETAIL);
}

/** Zera o bloqueio da Ana e devolve o PIN de teste (PUT com o mesmo PIN). */
const resetAna = () => setPin(local, anaId, ANA.pin);

test.beforeAll(async () => {
  expect(ANA.pin, 'WS_PIN0 em tests/.env.qa (rode qa-env up)').toMatch(/^\d{4}$/);
  expect(BIA.pin, 'Bia é o perfil sem PIN').toBeNull();
  anaId = await profileId(0);
  biaId = await profileId(1);
  local = await loginAs(1);
});
test.afterAll(async () => {
  // Deixa os perfis como o qa-env criou: Ana com WS_PIN0, Bia sem PIN, sem bloqueio.
  if (local) { await setPin(local, anaId, ANA.pin); await setPin(local, biaId, null); await local.dispose(); }
});

test.describe('seletor (GET /api/auth/profiles)', () => {
  test('local: os 2 perfis, ordem de criação, com hasPin e sem segredo', async () => {
    const list = await listProfiles();
    expect(list.map((p) => p.username)).toEqual(env.users.map((u) => u.username));
    for (const p of list) {
      expect(p).toEqual({ id: expect.stringMatching(UUID), username: expect.any(String), displayName: expect.any(String), hasPin: expect.any(Boolean) });
    }
    expect(list.map((p) => p.hasPin)).toEqual([true, false]);
    expect(JSON.stringify(list)).not.toMatch(/password|hash|senha|"pin"/i);
    expect(JSON.stringify(list)).not.toContain(`"${ANA.pin}"`);
  });

  test('remoto: aberto também, com cada cabeçalho do §1.1 e Host remoto → 200 (não 403)', async () => {
    for (const h of REMOTE_HEADERS) {
      const res = await raw('GET', '/api/auth/profiles', h);
      expect(res.status, `[${nameOf(h)}] → ${res.body}`).toBe(200);
      expect(res.json().map((p: { hasPin: boolean }) => p.hasPin), nameOf(h)).toEqual([true, false]);
    }
  });
});

test.describe('local: o PC nunca pede PIN', () => {
  test('Ana (com PIN) entra sem PIN; /api/me localAccess true', async () => {
    const res = await select(anaId);
    expect(res.status, res.body).toBe(200);
    expect(res.json()).toEqual({ id: anaId, username: ANA.username, displayName: ANA.displayName, localAccess: true });
    expect((await raw('GET', '/api/me', {}, undefined, res.cookie)).json().username).toBe(ANA.username);
  });

  test('PIN errado no local é ignorado → 200', async () => {
    expect((await select(anaId, {}, WRONG)).status).toBe(200);
    expect((await select(anaId, {}, null)).status).toBe(200);
  });

  test('Host local com e sem porta, maiúsculas: sem PIN → 200', async () => {
    const port = new URL(env.apiUrl).port;
    for (const host of ['localhost', `localhost:${port}`, '127.0.0.1', `127.0.0.1:${port}`, 'LOCALHOST']) {
      const res = await select(anaId, { Host: host });
      expect(res.status, `[Host ${host}] → ${res.body}`).toBe(200);
    }
  });

  test('Bia (sem PIN) entra; select dá a sessão de 30 dias', async () => {
    const ctx = await anon();
    const res = await ctx.post('/api/auth/select', { data: { userId: biaId } });
    expect(res.status(), await res.text()).toBe(200);
    expect(await res.json()).toEqual({ id: biaId, username: BIA.username, displayName: BIA.displayName, localAccess: true });
    const session = res.headersArray().find((h) => h.name.toLowerCase() === 'set-cookie' && /^SESSION=/i.test(h.value))?.value;
    expect(session).toMatch(/;\s*HttpOnly/i);
    expect(Number(/Max-Age=(\d+)/i.exec(session ?? '')?.[1]), 'Max-Age de 30 dias').toBe(30 * 24 * 3600);
    expect((await (await ctx.get('/api/me')).json()).username).toBe(BIA.username);
  });
});

test.describe('remoto: PIN só quando o perfil tem', () => {
  for (const h of REMOTE_HEADERS) {
    test(`[${nameOf(h)}] Ana sem PIN → 401; PIN certo → 200 localAccess false`, async () => {
      const no = await select(anaId, h);
      expectPinRejected(no, 'sem PIN');
      expect(no.cookie, 'PIN recusado não abre sessão').toBeUndefined();
      const ok = await select(anaId, h, ANA.pin);
      expect(ok.status, ok.body).toBe(200);
      expect(ok.json()).toEqual({ id: anaId, username: ANA.username, displayName: ANA.displayName, localAccess: false });
    });
  }

  test('Ana com PIN errado → 401 "PIN incorreto" e /api/me continua 401', async () => {
    const res = await select(anaId, REMOTE, WRONG);
    expectPinRejected(res, 'PIN errado');
    const ctx = await anon(REMOTE);
    expect((await ctx.get('/api/me')).status()).toBe(401);
    await resetAna();
  });

  test('Bia (sem PIN) entra direto pelo Tailscale; PIN mandado à toa não atrapalha', async () => {
    const res = await select(biaId, REMOTE);
    expect(res.status, res.body).toBe(200);
    expect(res.json().localAccess).toBe(false);
    const me = await raw('GET', '/api/me', REMOTE, undefined, res.cookie);
    expect(me.json()).toMatchObject({ username: BIA.username, localAccess: false });
    expect((await select(biaId, REMOTE, '1234')).status).toBe(200);
  });

  test('sessão remota da Ana: catálogo funciona, Configurações → 403', async () => {
    const ctx = await loginAs(0, REMOTE);
    expect((await ctx.get('/api/tracks?size=1')).status()).toBe(200);
    expect((await ctx.get('/api/settings/system')).status()).toBe(403);
  });

  for (const [label, pin] of [
    ['3 dígitos', '123'], ['5 dígitos', '12345'], ['com letra', '12a4'], ['com espaço', ' 123'],
    ['dígitos de largura total', '１２３４'], ['vazio', ''], ['número em vez de texto', 1234],
  ] as const) {
    test(`Ana com PIN malformado (${label}) → 400 ou 401, sem sessão`, async () => {
      const res = await select(anaId, REMOTE, pin);
      expect([400, 401], `${label} → ${res.body}`).toContain(res.status);
      expect(res.cookie).toBeUndefined();
      await resetAna();
    });
  }
});

test.describe('bloqueio: 5 PINs errados seguidos → 429 por 5 minutos', () => {
  test.beforeEach(resetAna);

  test('5 errados → 401 cada; o 6º (mesmo certo) → 429 com Retry-After ≤ 300 s', async () => {
    for (let i = 1; i <= 5; i++) expectPinRejected(await select(anaId, REMOTE, WRONG), `tentativa ${i}`);
    const locked = await select(anaId, REMOTE, ANA.pin);
    expect(locked.status, `6ª tentativa, PIN certo → ${locked.body}`).toBe(429);
    expect(locked.cookie, 'bloqueado não abre sessão').toBeUndefined();
    const retry = Number(locked.headers['retry-after']);
    expect(Number.isInteger(retry), `Retry-After em segundos: ${locked.headers['retry-after']}`).toBe(true);
    expect(retry).toBeGreaterThan(240);
    expect(retry).toBeLessThanOrEqual(300);
    expect(locked.json()).toMatchObject({ status: 429 });
    // continua bloqueado em outro cabeçalho remoto (o bloqueio é do perfil, não do cabeçalho)
    expect((await select(anaId, { 'X-Forwarded-For': '100.64.0.9' }, ANA.pin)).status).toBe(429);
  });

  test('bloqueado no remoto: o local entra normalmente e a Bia não é afetada', async () => {
    for (let i = 1; i <= 5; i++) await select(anaId, REMOTE, WRONG);
    expect((await select(anaId, REMOTE, ANA.pin)).status).toBe(429);
    const loc = await select(anaId);
    expect(loc.status, `local com a Ana bloqueada no remoto → ${loc.body}`).toBe(200);
    expect(loc.json().localAccess).toBe(true);
    expect((await select(biaId, REMOTE)).status, 'Bia remota').toBe(200);
  });

  test('acerto zera a contagem: 4 errados, certo, 4 errados, certo → nunca 429', async () => {
    for (let round = 1; round <= 2; round++) {
      for (let i = 1; i <= 4; i++) expectPinRejected(await select(anaId, REMOTE, WRONG), `rodada ${round}, tentativa ${i}`);
      const ok = await select(anaId, REMOTE, ANA.pin);
      expect(ok.status, `rodada ${round}: PIN certo → ${ok.body}`).toBe(200);
    }
  });

  test('PUT do PIN zera o bloqueio: depois dele, o PIN certo entra', async () => {
    for (let i = 1; i <= 5; i++) await select(anaId, REMOTE, WRONG);
    expect((await select(anaId, REMOTE, ANA.pin)).status).toBe(429);
    await setPin(local, anaId, ANA.pin);
    const ok = await select(anaId, REMOTE, ANA.pin);
    expect(ok.status, ok.body).toBe(200);
  });
});

test.describe('PUT /api/settings/profiles/{id}/pin', () => {
  test('definir, trocar e tirar o PIN da Bia (feito pela sessão local da Ana)', async () => {
    const ana = await loginAs(0); // qualquer perfil logado no PC muda o de qualquer perfil
    await setPin(ana, biaId, '2468');
    expect((await listProfiles()).find((p) => p.id === biaId)?.hasPin).toBe(true);
    expectPinRejected(await select(biaId, REMOTE), 'Bia sem PIN depois de definir');
    expect((await select(biaId, REMOTE, '2468')).status).toBe(200);
    expect((await select(biaId)).status, 'local continua sem PIN').toBe(200);

    await setPin(ana, biaId, '1357');
    expectPinRejected(await select(biaId, REMOTE, '2468'), 'PIN antigo');
    expect((await select(biaId, REMOTE, '1357')).status).toBe(200);

    await setPin(ana, biaId, null);
    expect((await listProfiles()).find((p) => p.id === biaId)?.hasPin).toBe(false);
    expect((await select(biaId, REMOTE)).status, 'sem PIN de novo: entra direto').toBe(200);
  });

  test('o próprio perfil troca o seu PIN', async () => {
    const ana = await loginAs(0);
    await setPin(ana, anaId, '8642');
    expect((await select(anaId, REMOTE, '8642')).status).toBe(200);
    await setPin(ana, anaId, ANA.pin);
    expect((await select(anaId, REMOTE, ANA.pin)).status).toBe(200);
  });

  for (const [label, pin] of [
    ['3 dígitos', '123'], ['5 dígitos', '12345'], ['com letra', '12a4'], ['com espaço', '123 '],
    ['dígitos de largura total', '１２３４'], ['vazio', ''], ['número em vez de texto', 1234], ['lista', ['1', '2', '3', '4']],
  ] as const) {
    test(`PIN inválido (${label}) → 400 com errors.pin; o PIN não muda`, async () => {
      const res = await local.put(`/api/settings/profiles/${biaId}/pin`, { data: { pin } });
      const body = await expectProblem(res, 400);
      expect.soft(Object.keys(body.errors ?? {}), JSON.stringify(body)).toContain('pin');
      expect((await listProfiles()).find((p) => p.id === biaId)?.hasPin).toBe(false);
    });
  }

  test('JSON quebrado → 400 (não 500)', async () => {
    await expectProblem(await local.put(`/api/settings/profiles/${biaId}/pin`, { headers: { 'Content-Type': 'application/json' }, data: '{"pin":' }), 400);
  });

  test('perfil inexistente → 404; id que não é UUID → 400 ou 404', async () => {
    await expectProblem(await local.put('/api/settings/profiles/01940f3a-0000-7000-8000-000000000000/pin', { data: { pin: '1234' } }), 404);
    expect([400, 404]).toContain((await local.put('/api/settings/profiles/qa_bia/pin', { data: { pin: '1234' } })).status());
  });

  test('sem sessão (local) → 401; pelo Tailscale, mesmo logado → 403', async () => {
    await expectProblem(await (await anon()).put(`/api/settings/profiles/${biaId}/pin`, { data: { pin: '1234' } }), 401);
    const remote = await loginAs(1, REMOTE);
    const res = await remote.put(`/api/settings/profiles/${biaId}/pin`, { data: { pin: '1234' } });
    await expectProblem(res, 403);
    expect((await listProfiles()).find((p) => p.id === biaId)?.hasPin, 'o PIN não pode ter mudado').toBe(false);
  });
});

test.describe('select: corpo', () => {
  test('perfil inexistente → 404 (local e remoto)', async () => {
    await expectProblem(await (await anon()).post('/api/auth/select', { data: { userId: '01940f3a-0000-7000-8000-000000000000' } }), 404);
    await expectProblem(await (await anon(REMOTE)).post('/api/auth/select', { data: { userId: '01940f3a-0000-7000-8000-000000000000', pin: '1234' } }), 404);
  });

  for (const [label, data] of [
    ['sem userId', {}],
    ['userId vazio', { userId: '' }],
    ['userId que não é UUID', { userId: 'qa_ana' }],
    ['userId número', { userId: 1 }],
  ] as const) {
    test(`corpo inválido (${label}) → 400`, async () => {
      await expectProblem(await (await anon()).post('/api/auth/select', { data }), 400);
    });
  }

  test('JSON quebrado → 400 (não 500)', async () => {
    const res = await (await anon()).post('/api/auth/select', { headers: { 'Content-Type': 'application/json' }, data: '{"userId":' });
    await expectProblem(res, 400);
  });

  test('"Trocar de perfil" = logout e select de outro', async () => {
    const ctx = await anon();
    await ctx.post('/api/auth/select', { data: { userId: anaId } });
    expect((await ctx.post('/api/auth/logout')).status()).toBe(204);
    await expectProblem(await ctx.get('/api/me'), 401);
    await ctx.post('/api/auth/select', { data: { userId: biaId } });
    expect((await (await ctx.get('/api/me')).json()).id).toBe(biaId);
  });

  test('select troca o id da sessão (session fixation)', async () => {
    const ctx = await anon();
    await ctx.post('/api/auth/select', { data: { userId: anaId } });
    const before = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
    await ctx.post('/api/auth/select', { data: { userId: biaId } });
    const after = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });
});
