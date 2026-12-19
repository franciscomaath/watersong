// Contrato §1: sessão de 30 dias persistida no SQLite (Spring Session JDBC), sobrevive a reinício do PC/API.
// v2: o restart-api mantém tests/.work/data (o mesmo WATERSONG_DATA_DIR), como reiniciar o app.
// Reinicia a API do QA (scripts/qa-env.mjs restart-api); por isso roda por último.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { anon, loginAs } from '../support/api';
import { env } from '../support/env';

test('a sessão sobrevive a reiniciar a API', async () => {
  test.skip(process.env.WS_SKIP_RESTART === '1', 'WS_SKIP_RESTART=1');
  test.setTimeout(240_000);
  const ctx = await loginAs(1);
  const cookie = (await ctx.storageState()).cookies.find((c) => c.name === 'SESSION')!.value;

  const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'qa-env.mjs');
  execFileSync(process.execPath, [script, 'restart-api'], { stdio: 'inherit' });

  const after = await anon();
  const me = await after.get('/api/me', { headers: { Cookie: `SESSION=${cookie}` } });
  expect(me.status(), await me.text()).toBe(200);
  expect((await me.json()).username).toBe(env.users[1].username);
});
