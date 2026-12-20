// Contrato v2 §1 (regras gerais) e §3.1 (auth). Critério do MVP mantido: "Sem login, /api/stream/* retorna 401".
// Rotas só locais (§1.1): 01-local-only. Seletor de perfil, PIN e bloqueio: 02-profiles.
import { expect, test } from '@playwright/test';
import { anon, expectProblem, loginAs, profileId, REMOTE, setPin, UUID } from '../support/api';
import { env } from '../support/env';

const PROTECTED = [
  ['GET', '/api/me'],
  ['GET', '/api/stream/1'],
  ['GET', '/api/stream/999999'],
  ['GET', '/api/covers/1'],
  ['GET', '/api/artists'],
  ['GET', '/api/albums'],
  ['GET', '/api/tracks'],
  ['GET', '/api/search?q=joao'],
  ['GET', '/api/library/scan/status'],
  ['POST', '/api/library/scan'],
  ['GET', '/api/plays/recent'],
  ['POST', '/api/plays'],
  ['GET', '/api/favorites'],
  ['PUT', '/api/favorites/4ce5f936718e765102308e84c3e6670c365ca4f0'],
  ['DELETE', '/api/favorites/4ce5f936718e765102308e84c3e6670c365ca4f0'],
  ['GET', '/api/playlists'],
  ['POST', '/api/playlists'],
  ['GET', '/api/playlists/01940f3b-1a2b-7c3d-8e4f-5a6b7c8d9e0f'],
  ['GET', '/api/sync/status'],
  ['GET', '/api/settings/roots'],
  ['GET', '/api/settings/system'],
  ['POST', '/api/settings/import/mvp'],
  ['GET', '/api/rota-que-nao-existe'],
] as const;

test.describe('sem sessão', () => {
  for (const [method, path] of PROTECTED) {
    test(`${method} ${path} → 401 ProblemDetail, sem redirect`, async () => {
      const ctx = await anon();
      const res = await ctx.fetch(path, { method, maxRedirects: 0, data: method === 'GET' ? undefined : {} });
      expect(res.headers()['location'], 'não pode redirecionar para login').toBeUndefined();
      await expectProblem(res, 401);
    });
  }

  test('stream com Range e sem sessão → 401 (não 206)', async () => {
    const ctx = await anon();
    const res = await ctx.get('/api/stream/1', { headers: { Range: 'bytes=0-99' }, maxRedirects: 0 });
    await expectProblem(res, 401);
  });

  test('cookie de sessão inventado → 401', async () => {
    const ctx = await anon();
    const res = await ctx.get('/api/me', { headers: { Cookie: 'SESSION=ZmFrZS1zZXNzaW9u' } });
    await expectProblem(res, 401);
  });
});

test.describe('entrar (seletor de perfil; o login por senha saiu em 2026-12-20)', () => {
  test('POST /api/auth/login não existe mais: não abre sessão', async () => {
    const ctx = await anon();
    const u = env.users[0];
    const res = await ctx.post('/api/auth/login', { data: { username: u.username, password: 'qualquer-coisa' }, maxRedirects: 0 });
    expect(res.status(), `login por senha deveria ter saído: ${await res.text()}`).not.toBe(200);
    expect([401, 404, 405], 'sem sessão a rota inexistente dá 401; com o guarda de rota, 404/405').toContain(res.status());
    expect(res.headersArray().some((h) => h.name.toLowerCase() === 'set-cookie' && /^SESSION=[^;]+/i.test(h.value) && !/Max-Age=0/i.test(h.value))).toBe(false);
    await expectProblem(await ctx.get('/api/me'), 401);
    // Com sessão, a rota também não volta a existir
    const logged = await loginAs(0);
    expect([404, 405]).toContain((await logged.post('/api/auth/login', { data: { username: u.username, password: 'x' } })).status());
  });

  test('select → 200 UserDto + cookie httpOnly, SameSite=Lax, 30 dias', async () => {
    const ctx = await anon();
    const u = env.users[0];
    const res = await ctx.post('/api/auth/select', { data: { userId: await profileId(0) } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ id: expect.stringMatching(UUID), username: u.username, displayName: u.displayName, localAccess: true });
    expect(JSON.stringify(body)).not.toMatch(/password|hash|pin/i);

    const setCookie = res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value);
    const session = setCookie.find((c) => /^SESSION=/i.test(c));
    expect(session, `Set-Cookie: ${setCookie.join(' | ')}`).toBeTruthy();
    expect(session).toMatch(/;\s*HttpOnly/i);
    expect(session).toMatch(/;\s*SameSite=Lax/i);
    expect(session).not.toMatch(/;\s*Secure/i); // WATERSONG_SECURE_COOKIE=false no ambiente de QA
    const maxAge = Number(/Max-Age=(\d+)/i.exec(session!)?.[1]);
    expect(maxAge, 'Max-Age de 30 dias').toBe(30 * 24 * 3600);

    const me = await ctx.get('/api/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toEqual(body);
  });

  test('os 2 perfis existem e são distintos', async () => {
    const a = await (await (await loginAs(0)).get('/api/me')).json();
    const b = await (await (await loginAs(1)).get('/api/me')).json();
    expect(a.username).toBe(env.users[0].username);
    expect(b.username).toBe(env.users[1].username);
    expect(a.id).not.toBe(b.id);
  });

  test('select com PIN errado não abre sessão (remoto)', async () => {
    const ctx = await anon(REMOTE);
    const res = await ctx.post('/api/auth/select', { data: { userId: await profileId(0), pin: env.users[0].pin === '0000' ? '1111' : '0000' } });
    await expectProblem(res, 401);
    expect((await ctx.get('/api/me')).status()).toBe(401);
    await setPin(await loginAs(0), await profileId(0), env.users[0].pin); // não deixa a tentativa contar para o bloqueio
  });

  test('select troca o id da sessão (proteção contra session fixation)', async () => {
    const ctx = await anon();
    await ctx.get('/api/me'); // pode ou não criar sessão anônima
    const before = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
    await ctx.post('/api/auth/select', { data: { userId: await profileId(0) } });
    const after = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')?.value;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });
});

test.describe('logout', () => {
  test('logout → 204, cookie apagado e /api/me volta a 401', async () => {
    const ctx = await loginAs(0);
    const stolen = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')!.value;
    const res = await ctx.post('/api/auth/logout');
    expect(res.status()).toBe(204);
    const setCookie = res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value).join(' | ');
    expect(setCookie, 'logout deve apagar o cookie').toMatch(/SESSION=;|SESSION=[^;]*;.*Max-Age=0/i);
    await expectProblem(await ctx.get('/api/me'), 401);

    // A sessão foi invalidada no servidor: reusar o cookie antigo também dá 401.
    const replay = await anon();
    await expectProblem(await replay.get('/api/me', { headers: { Cookie: `SESSION=${stolen}` } }), 401);
  });

  test('logout sem sessão → 204', async () => {
    const ctx = await anon();
    expect((await ctx.post('/api/auth/logout')).status()).toBe(204);
  });
});

test.describe('regras gerais', () => {
  test('CSRF desligado: mutação JSON logada não exige token', async () => {
    const ctx = await loginAs(0);
    const res = await ctx.post('/api/auth/logout');
    expect(res.status()).toBe(204);
  });
});
