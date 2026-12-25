import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app';
import { checkDatabase } from '../src/config/prisma';

test('health stays available when Prisma fails and errors are redacted', async t => {
  const query = t.mock.fn(async (): Promise<Array<{ result: number }>> => {
    throw new Error('private-diagnostic');
  });
  const server = createApp(() => checkDatabase(query)).listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const url = 'http://127.0.0.1:' + addr.port + '/health';
  assert.deepEqual(await (await fetch(url)).json(), { status: 'ok' });
  assert.equal(query.mock.callCount(), 0);
  const failed = await fetch(url + '/db');
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /private-diagnostic/);
  query.mock.mockImplementation(async () => [{ result: 1 }]);
  const ok = await (await fetch(url + '/db')).json();
  assert.equal(ok.result, 1);
  assert.ok(ok.durationMs >= 0);
});
