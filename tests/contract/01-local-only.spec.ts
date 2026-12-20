// Contrato v2 §1.1: rotas só locais. Critério de pronto 5 da etapa 1:
// "Pelo Tailscale (iPhone), Configurações não aparece e /api/settings/** dá 403."
//
// Aceita só com Host localhost/127.0.0.1 (com ou sem porta) E sem X-Forwarded-For, X-Forwarded-Host,
// X-Forwarded-Proto, X-Forwarded-Port, X-Real-IP, Via, Forwarded nem qualquer Tailscale-*
// (sem diferenciar maiúsculas; lista ampliada no contrato em main 6281bc0). Senão 403 com
// detail "Disponível só no próprio computador". O guarda roda ANTES da autenticação (403, não 401).
// O Host é trocado com node:http (raw), porque o APIRequestContext não deixa.
import { expect, test } from '@playwright/test';
import { cookieOf, loginAs, profileId, raw, UUID } from '../support/api';
import { env } from '../support/env';

const port = new URL(env.apiUrl).port;
const DETAIL = 'Disponível só no próprio computador';

/**
 * Rotas só locais: [método, caminho, corpo]. Cobrem /api/settings/** e /api/setup/**.
 * Desde 2026-12-20, /api/auth/profiles e /api/auth/select são abertos também no remoto (PIN): 02-profiles.
 */
const LOCAL_ONLY: [string, string, unknown?][] = [
  ['GET', '/api/settings/roots'],
  ['POST', '/api/settings/roots', { path: 'C:\\nao-existe', label: 'x' }],
  ['POST', '/api/settings/roots/pick'],
  ['DELETE', '/api/settings/roots/999999'],
  ['POST', '/api/settings/roots/999999/scan'],
  ['GET', '/api/settings/system'],
  ['PATCH', '/api/settings/system', { autostart: false }],
  ['POST', '/api/settings/import/mvp', { format: 'x', version: 0 }],
  ['GET', '/api/settings/rota-que-nao-existe'],
  ['GET', '/api/setup/state'],
  ['POST', '/api/setup', {}],
  ['PUT', '/api/settings/profiles/01940f3a-7c2e-7b4d-9a51-2f6c0e8d1a22/pin', { pin: '1234' }],
];

/** Cabeçalhos que tornam a requisição "remota". */
const REMOTE_HEADERS: Record<string, string>[] = [
  { 'X-Forwarded-For': '100.101.102.103' },
  { 'x-forwarded-for': '127.0.0.1' }, // mesmo dizendo 127.0.0.1: a presença já basta
  { 'X-Forwarded-Host': 'pc.tail1234.ts.net' },
  { 'X-Forwarded-Proto': 'https' },
  { 'X-Forwarded-Port': '443' },
  { 'X-Real-IP': '100.101.102.103' },
  { Via: '1.1 caddy' },
  { 'x-real-ip': '127.0.0.1' },
  { Forwarded: 'for=100.101.102.103;proto=https;host=pc.tail1234.ts.net' },
  { 'Tailscale-User-Login': 'francisco@example.com' },
  { 'Tailscale-User-Name': 'Francisco' },
  { 'TAILSCALE-USER-PROFILE-PIC': 'https://example.com/a.png' },
  { 'tailscale-qualquer-coisa': '1' },
];

/** Host que não é local (o tailscale serve repassa o nome da máquina). */
const BAD_HOSTS = ['pc.tail1234.ts.net', '100.101.102.103:8090', '192.168.0.10', 'localhost.evil.com', '127.0.0.1.nip.io', 'evil.com:80'];
const GOOD_HOSTS = ['localhost', `localhost:${port}`, '127.0.0.1', `127.0.0.1:${port}`, 'LOCALHOST'];

function expect403(res: Awaited<ReturnType<typeof raw>>, what: string) {
  expect(res.status, `${what} → ${res.body}`).toBe(403);
  expect(res.headers['content-type'] ?? '', `${what}: Content-Type`).toMatch(/application\/(problem\+)?json/);
  const body = res.json();
  expect(body.status, what).toBe(403);
  expect.soft(body.detail, `${what}: detail`).toBe(DETAIL);
}

test.describe('sem sessão: o guarda vem antes da autenticação (403, não 401)', () => {
  for (const [method, path, body] of LOCAL_ONLY) {
    for (const h of REMOTE_HEADERS) {
      const name = Object.keys(h)[0];
      test(`${method} ${path} + ${name} → 403`, async () => {
        expect403(await raw(method, path, h, body), `${method} ${path} [${name}]`);
      });
    }
    test(`${method} ${path} com Host remoto → 403`, async () => {
      for (const host of BAD_HOSTS) expect403(await raw(method, path, { Host: host }, body), `${method} ${path} [Host ${host}]`);
    });
  }
});

test.describe('com sessão remota (celular logado com PIN): continua 403', () => {
  for (const [method, path, body] of LOCAL_ONLY) {
    test(`${method} ${path} + Tailscale-User-Login (logado) → 403`, async () => {
      const cookie = await cookieOf(await loginAs(0));
      expect403(await raw(method, path, { 'Tailscale-User-Login': 'francisco@example.com' }, body, cookie), `${method} ${path}`);
      expect403(await raw(method, path, { 'X-Forwarded-For': '100.101.102.103' }, body, cookie), `${method} ${path}`);
    });
  }
});

test.describe('local: passa pelo guarda', () => {
  test('Host local (com e sem porta, maiúsculas): GET /api/setup/state e /api/auth/profiles → 200', async () => {
    for (const host of GOOD_HOSTS) {
      for (const path of ['/api/setup/state', '/api/auth/profiles']) {
        const res = await raw('GET', path, { Host: host });
        expect(res.status, `${path} [Host ${host}] → ${res.body}`).toBe(200);
      }
    }
  });

  test('local sem sessão em /api/settings/** → 401 (o guarda deixou passar; falta sessão)', async () => {
    for (const path of ['/api/settings/roots', '/api/settings/system']) {
      const res = await raw('GET', path);
      expect(res.status, `${path} → ${res.body}`).toBe(401);
    }
  });

  test('local com sessão: GET /api/settings/roots e /system → 200', async () => {
    const cookie = await cookieOf(await loginAs(0));
    for (const host of GOOD_HOSTS) {
      for (const path of ['/api/settings/roots', '/api/settings/system']) {
        const res = await raw('GET', path, { Host: host }, undefined, cookie);
        expect(res.status, `${path} [Host ${host}] → ${res.body}`).toBe(200);
      }
    }
  });

  test('cabeçalhos parecidos que NÃO são de proxy não bloqueiam (X-Real-IP, X-Forwarded-Port não estão na lista)', async () => {
    // O contrato lista exatamente quais cabeçalhos bloqueiam; outros não devem bloquear.
    const res = await raw('GET', '/api/setup/state', { 'X-Requested-With': 'XMLHttpRequest', 'X-Tailscale': 'nao-e-prefixo' });
    expect(res.status, res.body).toBe(200);
  });
});

test.describe('rotas comuns pelo Tailscale funcionam (o celular usa o app)', () => {
  test('seletor com PIN, /api/me com localAccess false, catálogo e stream', async () => {
    const h = { 'Tailscale-User-Login': 'francisco@example.com', 'X-Forwarded-For': '100.101.102.103', 'X-Forwarded-Proto': 'https' };
    const u = env.users[0];
    const profiles = await raw('GET', '/api/auth/profiles', h);
    expect(profiles.status, `seletor aberto no remoto → ${profiles.body}`).toBe(200);
    const login = await raw('POST', '/api/auth/select', h, { userId: await profileId(0), pin: u.pin });
    expect(login.status, login.body).toBe(200);
    expect(login.json()).toEqual({ id: expect.stringMatching(UUID), username: u.username, displayName: u.displayName, localAccess: false });
    const cookie = String(login.headers['set-cookie']?.find((c) => c.startsWith('SESSION='))?.split(';')[0]);
    const me = await raw('GET', '/api/me', h, undefined, cookie);
    expect(me.status).toBe(200);
    expect(me.json().localAccess, '/api/me pelo Tailscale').toBe(false);
    for (const path of ['/api/tracks?size=1', '/api/search?q=joao', '/api/favorites', '/api/playlists', '/api/sync/status']) {
      const r = await raw('GET', path, h, undefined, cookie);
      expect(r.status, `${path} → ${r.body}`).toBe(200);
    }
  });

  test('local: /api/me com localAccess true; com cabeçalho de proxy, false (mesma sessão)', async () => {
    const cookie = await cookieOf(await loginAs(0));
    expect((await raw('GET', '/api/me', {}, undefined, cookie)).json().localAccess).toBe(true);
    expect((await raw('GET', '/api/me', { Forwarded: 'for=100.101.102.103' }, undefined, cookie)).json().localAccess).toBe(false);
    expect((await raw('GET', '/api/me', { Host: 'pc.tail1234.ts.net' }, undefined, cookie)).json().localAccess).toBe(false);
  });

  test('sem sessão e remoto, rota comum → 401 (não 403)', async () => {
    const r = await raw('GET', '/api/tracks', { 'Tailscale-User-Login': 'x' });
    expect(r.status, r.body).toBe(401);
  });
});
