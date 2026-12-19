// Contrato v2 §3.7 (GET/PATCH /api/settings/system) e §3.9 (sync desligado na etapa 1).
// Critério 6 (parte automatizável): "Abrir com o Windows" liga e desliga. No teste o back usa a
// implementação falsa (WATERSONG_FAKE_SYSTEM=true): nada é escrito no registro. O registro real é roteiro manual.
import { expect, test } from '@playwright/test';
import { expectProblem, loginAs } from '../support/api';

test.describe.configure({ mode: 'serial' });

type System = { autostart: boolean; port: number; version: string; dataDir: string; restartRequired: boolean; installed: boolean };

test('GET /api/settings/system: campos do contrato; dataDir é a pasta de dados do QA; installed false fora do .exe', async () => {
  const ctx = await loginAs(0);
  const res = await ctx.get('/api/settings/system');
  expect(res.status(), await res.text()).toBe(200);
  const s: System = await res.json();
  expect(s).toEqual({
    autostart: expect.any(Boolean), port: 8081, version: expect.stringMatching(/^2\./), dataDir: expect.any(String),
    restartRequired: false, installed: false,
  });
  expect(s.dataDir.replaceAll('\\', '/').toLowerCase(), 'WATERSONG_DATA_DIR do qa-env').toContain('/tests/.work/data');
});

test('autostart liga e desliga (implementação falsa), e o GET reflete', async () => {
  const ctx = await loginAs(0);
  for (const value of [true, false, true, false]) {
    const res = await ctx.patch('/api/settings/system', { data: { autostart: value } });
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).autostart).toBe(value);
    expect(((await (await ctx.get('/api/settings/system')).json()) as System).autostart).toBe(value);
  }
});

test('porta fora de 1024–65535 → 400 com errors.port; nada muda', async () => {
  const ctx = await loginAs(0);
  for (const port of [0, 80, 1023, 65536, -1, 'abc', 8090.5]) {
    const body = await expectProblem(await ctx.patch('/api/settings/system', { data: { port } }), 400);
    expect.soft(body.errors?.port, `port ${port}: errors.port`).toBeTruthy();
  }
  expect(((await (await ctx.get('/api/settings/system')).json()) as System).port).toBe(8081);
});

test('porta válida → restartRequired true; voltar para a atual → false', async () => {
  const ctx = await loginAs(0);
  const a = await ctx.patch('/api/settings/system', { data: { port: 8091 } });
  expect(a.status(), await a.text()).toBe(200);
  // `port` é a porta EM USO (o front, desde e72eea4, mostra a salva à parte e "agora ele usa a {port}")
  expect(await a.json()).toMatchObject({ port: 8081, restartRequired: true });
  // a porta só vale depois de reiniciar: a API continua respondendo na 8081
  expect((await ctx.get('/api/me')).status()).toBe(200);
  const b = await ctx.patch('/api/settings/system', { data: { port: 8081 } });
  expect(await b.json()).toMatchObject({ port: 8081 });
  expect.soft((await b.json()).restartRequired, 'voltou para a porta em uso').toBe(false);
});

test('PATCH vazio → 200 sem mudar nada; campos desconhecidos não quebram', async () => {
  const ctx = await loginAs(0);
  const before: System = await (await ctx.get('/api/settings/system')).json();
  const res = await ctx.patch('/api/settings/system', { data: {} });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual(before);
  const res2 = await ctx.patch('/api/settings/system', { data: { dataDir: 'C:\\outro' } });
  expect([200, 400]).toContain(res2.status());
  expect(((await (await ctx.get('/api/settings/system')).json()) as System).dataDir, 'dataDir não muda pela API').toBe(before.dataDir);
});

test('autostart com tipo errado → 400', async () => {
  const ctx = await loginAs(0);
  await expectProblem(await ctx.patch('/api/settings/system', { data: { autostart: 'sim' } }), 400);
});

test('o outro perfil também acessa Configurações no PC (são do app, não do perfil)', async () => {
  const ctx = await loginAs(1);
  expect((await ctx.get('/api/settings/system')).status()).toBe(200);
  expect((await ctx.get('/api/settings/roots')).status()).toBe(200);
});

test('GET /api/sync/status na etapa 1: state "disabled"', async () => {
  const ctx = await loginAs(0);
  const res = await ctx.get('/api/sync/status');
  expect(res.status(), await res.text()).toBe(200);
  expect((await res.json()).state).toBe('disabled');
});
