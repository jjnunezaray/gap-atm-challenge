import assert from 'node:assert/strict';
import test from 'node:test';
import { api, ApiError } from '../src/api.ts';

const state = {
  version: 1,
  accounts: [
    { id: 'checking', name: 'Checking', currency: 'USD', balance: '10.00' },
    { id: 'savings', name: 'Savings', currency: 'USD', balance: '0.00' },
  ],
  transactions: [],
};

test('posts monetary input as a string and uses the confirmed server state', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(state));

  assert.deepEqual(await api.deposit('checking', '10.00'), state);
  const [path, options] = fetch.mock.calls[0].arguments;
  assert.equal(path, '/api/deposits');
  assert.equal(options.method, 'POST');
  assert.deepEqual(JSON.parse(options.body), { accountId: 'checking', amount: '10.00' });
  assert.equal(fetch.mock.calls.length, 1);
});

test('sends both transfer accounts and never calculates new balances locally', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(state));

  await api.transfer('checking', 'savings', '0.01');
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), {
    fromAccountId: 'checking', toAccountId: 'savings', amount: '0.01',
  });
});

test('preserves an insufficient-funds message as a confirmed rejection', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(
    { detail: 'The source account has insufficient funds.' }, { status: 409 },
  ));

  await assert.rejects(api.withdraw('checking', '20'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.match(error.message, /insufficient funds/);
    assert.equal(error.outcomeUnknown, false);
    return true;
  });
});

test('a lost mutation response requires refresh and is never automatically retried', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });

  await assert.rejects(api.deposit('checking', '10'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.outcomeUnknown, true);
    assert.match(error.message, /Refresh balances and history/);
    return true;
  });
  assert.equal(fetch.mock.calls.length, 1);
});

test('an unsuccessful read does not imply an unknown monetary operation', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });

  await assert.rejects(api.getState(), (error) => {
    assert.equal(error.outcomeUnknown, false);
    assert.match(error.message, /API is running/);
    return true;
  });
});

test('a server failure after a mutation requires a state refresh', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('Unavailable', { status: 503 }));

  await assert.rejects(api.deposit('checking', '1'), (error) => {
    assert.equal(error.outcomeUnknown, true);
    assert.match(error.message, /Refresh balances and history/);
    return true;
  });
});

test('an unreadable successful mutation response also requires refresh', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('not json', { status: 200 }));

  await assert.rejects(api.deposit('checking', '1'), (error) => {
    assert.equal(error.outcomeUnknown, true);
    return true;
  });
});
