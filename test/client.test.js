// -----------------------------------------------------------------------------
// The client of the API, on answers recorded from a real I Hate Money server:
// what is kept of a project and of its bills, and how each failure is told.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IhmClient, IhmError, normalizeBill, normalizeProject } from '../src/ihatemoney.js';
import { NetworkError } from '../src/http.js';
import { fixture } from './helpers/world.js';

const client = (answer) =>
  new IhmClient({
    serverUrl: 'http://192.0.2.10:8000',
    project: { id: 'lilas', code: 'pa:ss é' },
    request: async (url, options) => answer(url, options),
  });

test('the project: its currency and the balances rounded to the cent, never the email', () => {
  const project = normalizeProject(fixture('ihatemoney/lilas-project.json'));
  assert.deepEqual(project, {
    id: 'lilas',
    name: 'Coloc des Lilas',
    currency: 'EUR',
    members: [
      { id: 4, name: 'Camille', activated: true, balance: 754.24 },
      { id: 5, name: 'Léo', activated: true, balance: -303.26 },
      { id: 6, name: 'Alex', activated: true, balance: -305.77 },
      { id: 7, name: 'Sam', activated: false, balance: -145.2 },
    ],
  });
  // "XXX" is the currency of a project without currency.
  assert.equal(
    normalizeProject({ ...project, default_currency: 'XXX', members: [] }).currency,
    null,
  );
});

test('the bills: type, amounts, payer and owers', () => {
  const bills = fixture('ihatemoney/lilas-bills.json').map(normalizeBill);
  assert.deepEqual(bills[0], {
    id: 9,
    type: 'Expense',
    what: 'Électricité',
    payerId: 7,
    owerIds: [4, 5, 6, 7],
    amount: 86.4,
    converted: 86.4,
    currency: 'EUR',
    date: '2026-12-18',
  });
  assert.equal(bills.find((bill) => bill.what === 'Sam rembourse Camille').type, 'Reimbursement');
  assert.equal(normalizeBill({ what: 'no id' }), null);
});

test('basic authentication with the private code, in UTF-8', async () => {
  let header;
  await client((url, options) => {
    header = options.headers.authorization;
    return { status: 200, body: JSON.stringify(fixture('ihatemoney/lilas-project.json')) };
  }).project();
  assert.equal(Buffer.from(header.slice(6), 'base64').toString('utf8'), 'lilas:pa:ss é');
});

test('each failure has its kind, and tells whether a write may have been done', async () => {
  const cases = [
    [{ status: 401, body: '{"message": "..."}' }, 'unauthorized', false],
    [{ status: 400, body: '{"payer": ["Not a valid choice."]}' }, 'invalid', false],
    [{ status: 404, body: '<html></html>' }, 'notFound', false],
    [{ status: 502, body: 'Bad gateway' }, 'server', true],
    [{ status: 200, body: '<html>login</html>' }, 'badAnswer', true],
  ];
  for (const [answer, kind, maybeSent] of cases) {
    await assert.rejects(client(() => answer).project(), (err) => {
      assert.ok(err instanceof IhmError);
      assert.equal(err.kind, kind);
      assert.equal(err.maybeSent, maybeSent);
      assert.ok(!err.message.includes('pa:ss'), 'no code in the message');
      return true;
    });
  }
  await assert.rejects(
    client(() => {
      throw new NetworkError('Network error (ECONNREFUSED)', {
        code: 'ECONNREFUSED',
        maybeSent: false,
      });
    }).addBill({ what: 'x', payer: 1, payedFor: [1], amount: 1, date: '2026-12-24' }),
    (err) => err.kind === 'network' && err.maybeSent === false,
  );
  await assert.rejects(
    client(() => {
      throw new NetworkError('redirect', { code: 'EREDIRECT', maybeSent: false });
    }).project(),
    (err) => err.kind === 'badAnswer',
  );
  await assert.rejects(
    client(() => ({ status: 200, body: '{"id": "lilas"}' })).project(),
    (err) => err.kind === 'badAnswer',
  );
  await assert.rejects(
    client(() => ({ status: 200, body: '{}' })).bills(),
    (err) => err.kind === 'badAnswer',
  );
});

test('a new bill: its id', async () => {
  const id = await client(() => ({ status: 201, body: '42\n' })).addBill({
    what: 'x',
    payer: 4,
    payedFor: [4],
    amount: 1,
    date: '2026-12-24',
  });
  assert.equal(id, 42);
});
