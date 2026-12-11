import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createDemoWorker } from './worker.mjs';

const origin = 'https://private.example.test';
const schema = readFileSync(new URL('./migrations/0000_private_recipients.sql', import.meta.url), 'utf8');

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(schema);
  const db = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => statement.get(...args),
            all: () => ({ results: statement.all(...args) }),
            run: () => ({ meta: statement.run(...args) }),
          };
        },
      };
    },
  };
  const worker = createDemoWorker('<body data-directory="off" data-live-check="demo">', () => {
    assert.fail('Directory must not use the FinCloud lookup');
  });
  const env = { RECIPIENTS_DB: db, RECIPIENT_LOOKUP_KEY: 'local-test-only' };
  function request(path, { method = 'GET', user = 'owner', body, headers = {} } = {}) {
    return worker.fetch(new Request(origin + path, {
      method,
      headers: {
        Origin: origin,
        ...(user ? { 'oai-authenticated-user-id': user } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    }), env);
  }
  return { request, sqlite };
}

test('stores masked bank numbers, preserves leading zeroes and updates an existing recipient', async (t) => {
  const { request, sqlite } = fixture(t);
  const entry = { provider: 'bca', number: '0001239001', name: 'Penerima Satu' };
  assert.equal((await request('/api/recipients', { method: 'POST', body: entry })).status, 200);
  assert.equal((await request('/api/recipients', { method: 'POST', body: { ...entry, name: 'Nama Baru' } })).status, 200);
  const response = await request('/api/recipients/lookup', { method: 'POST', body: entry });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const { id, ...match } = await response.json();
  assert.match(id, /^[a-f0-9-]{36}$/);
  assert.deepEqual(match, { status: 'listed', provider: 'bca', lastFour: '9001', name: 'Nama Baru' });
  assert.deepEqual(await (await request('/api/recipients')).json(), { apiKeyActive: false });
  assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM private_recipients').all()).includes(entry.number));
  const notListed = await request('/api/recipients/lookup', { method: 'POST', body: { ...entry, provider: 'bri' } });
  assert.equal((await notListed.json()).status, 'not_listed');
});

test('normalizes a DANA number and keeps each account directory private', async (t) => {
  const { request } = fixture(t);
  const entry = { provider: 'dana', number: '812-0000-4321', name: 'Contoh DANA' };
  await request('/api/recipients', { method: 'POST', body: entry });
  const body = { provider: 'dana', number: '+62 812 0000 4321' };
  assert.equal((await request('/api/recipients/lookup', { method: 'POST', body })).status, 200);
  assert.equal((await request('/api/recipients/lookup', { method: 'POST', body, user: 'other' })).status, 404);
  assert.deepEqual(await (await request('/api/recipients', { user: 'other' })).json(), { apiKeyActive: false });
  const { id } = await (await request('/api/recipients/lookup', { method: 'POST', body })).json();
  const itemPath = '/api/recipients/' + id;
  assert.equal((await request(itemPath, { method: 'DELETE', user: 'other' })).status, 404);
  assert.equal((await request(itemPath, { method: 'DELETE' })).status, 200);
  assert.equal((await request('/api/recipients/lookup', { method: 'POST', body })).status, 404);
});

test('allows a read-only service key and rejects the key after rotation or revocation', async (t) => {
  const { request, sqlite } = fixture(t);
  const body = { provider: 'bni', number: '0001239002', name: 'Contoh API' };
  await request('/api/recipients', { method: 'POST', body });
  const issue = async () => (await (await request('/api/recipients/key', { method: 'POST' })).json()).key;
  const service = (key) => ({ method: 'POST', headers: { 'x-sidaps-recipient-key': key }, user: null, body });
  const first = await issue();
  assert.match(first, /^sidaps_[a-f0-9]{64}$/);
  assert.notEqual(sqlite.prepare('SELECT key_hash FROM private_recipient_api_keys').get().key_hash, first);
  const match = await request('/api/recipients/lookup', service(first));
  assert.equal(match.status, 200);
  assert.equal('id' in await match.json(), false);
  assert.deepEqual(await (await request('/api/recipients')).json(), { apiKeyActive: true });
  assert.equal((await request('/api/recipients', service(first))).status, 401);
  const second = await issue();
  assert.equal((await request('/api/recipients/lookup', service(first))).status, 401);
  assert.equal((await request('/api/recipients/lookup', service(second))).status, 200);
  await request('/api/recipients/key', { method: 'DELETE' });
  assert.equal((await request('/api/recipients/lookup', service(second))).status, 401);
});

test('rejects cross-origin edits, anonymous reads and unsupported providers', async (t) => {
  const { request } = fixture(t);
  const body = { provider: 'bca', number: '0001239003', name: 'Contoh Blokir' };
  assert.equal((await request('/api/recipients', { method: 'POST', body, headers: { Origin: 'https://other.example.test' } })).status, 403);
  assert.equal((await request('/api/recipients', { user: null })).status, 401);
  assert.equal((await request('/api/recipients', { method: 'POST', body: { ...body, provider: 'all' } })).status, 400);
});
