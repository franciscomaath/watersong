// Contrato v2 §3.1: seletor de perfil no próprio PC (decisão do Francisco, 2026-12-16).
// GET /api/auth/profiles e POST /api/auth/select: só locais, sem sessão. Senha só no acesso remoto.
import { expect, test } from '@playwright/test';
import { anon, expectProblem, loginAs, UUID } from '../support/api';
import { env } from '../support/env';

type Profile = { id: string; username: string; displayName: string };

async function profiles(): Promise<Profile[]> {
  const res = await (await anon()).get('/api/auth/profiles');
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
}

test('GET /api/auth/profiles: os 2 perfis, ordem de criação, sem senha', async () => {
  const list = await profiles();
  expect(list.map((p) => p.username)).toEqual(env.users.map((u) => u.username));
  for (const p of list) {
    expect(p).toEqual({ id: expect.stringMatching(UUID), username: expect.any(String), displayName: expect.any(String) });
  }
  expect(JSON.stringify(list)).not.toMatch(/password|hash|senha/i);
});

test('POST /api/auth/select → 200 UserDto + cookie de 30 dias; /api/me é desse perfil', async () => {
  const ctx = await anon();
  const bia = (await profiles()).find((p) => p.username === env.users[1].username)!;
  const res = await ctx.post('/api/auth/select', { data: { userId: bia.id } });
  expect(res.status(), await res.text()).toBe(200);
  expect(await res.json()).toEqual({ ...bia, localAccess: true });
  const session = res.headersArray().find((h) => h.name.toLowerCase() === 'set-cookie' && /^SESSION=/i.test(h.value))?.value;
  expect(session).toMatch(/;\s*HttpOnly/i);
  expect(Number(/Max-Age=(\d+)/i.exec(session ?? '')?.[1]), 'Max-Age de 30 dias').toBe(30 * 24 * 3600);
  expect((await (await ctx.get('/api/me')).json()).username).toBe(bia.username);
});

test('select e login por senha dão o mesmo id de usuário', async () => {
  const ana = (await profiles()).find((p) => p.username === env.users[0].username)!;
  const byPassword = await (await (await loginAs(0)).get('/api/me')).json();
  expect(byPassword.id).toBe(ana.id);
});

test('"Trocar de perfil" = logout e select de outro', async () => {
  const ctx = await anon();
  const [ana, bia] = await profiles();
  await ctx.post('/api/auth/select', { data: { userId: ana.id } });
  expect((await ctx.post('/api/auth/logout')).status()).toBe(204);
  await expectProblem(await ctx.get('/api/me'), 401);
  await ctx.post('/api/auth/select', { data: { userId: bia.id } });
  expect((await (await ctx.get('/api/me')).json()).id).toBe(bia.id);
});

test('select troca o id da sessão (session fixation)', async () => {
  const ctx = await anon();
  const [ana, bia] = await profiles();
  await ctx.post('/api/auth/select', { data: { userId: ana.id } });
  const before = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
  await ctx.post('/api/auth/select', { data: { userId: bia.id } });
  const after = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
  expect(after).toBeTruthy();
  expect(after).not.toBe(before);
});

test('select de perfil inexistente → 404', async () => {
  await expectProblem(await (await anon()).post('/api/auth/select', { data: { userId: '01940f3a-0000-7000-8000-000000000000' } }), 404);
});

for (const [label, data] of [
  ['sem userId', {}],
  ['userId vazio', { userId: '' }],
  ['userId que não é UUID', { userId: 'qa_ana' }],
  ['userId número', { userId: 1 }],
] as const) {
  test(`select com corpo inválido (${label}) → 400`, async () => {
    await expectProblem(await (await anon()).post('/api/auth/select', { data }), 400);
  });
}

test('select com JSON quebrado → 400 (não 500)', async () => {
  const res = await (await anon()).post('/api/auth/select', { headers: { 'Content-Type': 'application/json' }, data: '{"userId":' });
  await expectProblem(res, 400);
});
