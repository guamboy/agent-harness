import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.mjs';
import { Store } from '../src/store.mjs';

let dir, server, url;
const entry = { name: 'Ada', email: 'ada@example.com', message: 'Hello' };
const post = (body) =>
  fetch(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'guestbook-'));
  server = createApp(new Store(join(dir, 'nested', 'entries.json')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/entries`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true });
});

test('starts empty', async () => {
  assert.deepEqual(await (await fetch(url)).json(), []);
});

test('stores an entry and never returns the email', async () => {
  const created = await post(entry);
  assert.equal(created.status, 201);
  assert.deepEqual(Object.keys(await created.json()).sort(), ['createdAt', 'id', 'message', 'name']);
  assert.ok(!(await (await fetch(url)).text()).includes(entry.email));
  assert.ok((await readFile(join(dir, 'nested', 'entries.json'), 'utf8')).includes(entry.email));
});

test('keeps every concurrent entry, newest first', async () => {
  const earlier = (await (await fetch(url)).json()).length;
  await Promise.all(Array.from({ length: 10 }, (_, i) => post({ ...entry, message: `m${i}` })));
  await post({ ...entry, message: 'last' });
  const entries = await (await fetch(url)).json();
  assert.equal(entries.length, earlier + 11);
  assert.equal(entries[0].message, 'last');
});

test('rejects bad input', async () => {
  for (const body of [{}, { ...entry, name: ' ' }, { ...entry, email: 'nope' }, { ...entry, message: 'x'.repeat(1001) }, null, 'not json']) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal((await post({ ...entry, message: 'x'.repeat(20_000) })).status, 413);
});

test('rejects unknown paths and methods', async () => {
  assert.equal((await fetch(url.replace('/entries', '/other'))).status, 404);
  assert.equal((await fetch(url, { method: 'DELETE' })).status, 405);
});
