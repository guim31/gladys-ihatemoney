// -----------------------------------------------------------------------------
// The refresh cycle against the fake I Hate Money: requests and credentials,
// devices, states of the devices added in Gladys, connection status, the
// scene trigger, the container's own timer, and what is kept under /data.
// -----------------------------------------------------------------------------

import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  CODES,
  CONFIG,
  SERVER,
  TOKEN,
  TWO_PROJECTS,
  createAll,
  createApi,
  createClock,
  createWorld,
  cycle,
  deviceOf,
  featureId,
} from './helpers/world.js';
import { registerHandlers } from '../src/app.js';
import { MAX_FIRED_PER_READING } from '../src/monitor.js';
import { Store } from '../src/store.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const last = (w, project, key) => w.fake.lastState(featureId(deviceOf(w, project), key));
// Intl separates thousands and currencies with narrow no-break spaces.
const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));
const events = (w) => plain(w.fake.sceneEvents.filter((event) => event.key === 'new_expense'));
const basic = (id, code) => `Basic ${Buffer.from(`${id}:${code}`).toString('base64')}`;

test('a reading asks the project then its bills, with the private code or the token', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  assert.deepEqual(
    w.api.requests.map(({ method, url }) => `${method} ${url.href}`),
    [
      `GET ${SERVER}/api/projects/lilas`,
      `GET ${SERVER}/api/projects/lilas/bills`,
      `GET ${SERVER}/api/projects/vacances`,
      `GET ${SERVER}/api/projects/vacances/bills`,
    ],
  );
  assert.equal(w.api.requests[0].headers.authorization, basic('lilas', CODES.lilas));
  assert.equal(w.api.requests[2].headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('one device per project, a balance per participant, never the contact email', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  const lilas = deviceOf(w, 'lilas');
  assert.equal(lilas.name, 'Coloc des Lilas');
  assert.equal(lilas.should_poll, false);
  assert.deepEqual(
    lilas.features.map((feature) => [feature.name, feature.external_id.split(':').at(-1)]),
    [
      ['Camille', 'balance_4'],
      ['Léo', 'balance_5'],
      ['Alex', 'balance_6'],
      ['Sam', 'balance_7'],
      ['Total dépensé', 'total_spent'],
      ['Dernière dépense', 'last_expense'],
      ['Montant de la dernière dépense', 'last_expense_amount'],
    ],
  );
  assert.equal(lilas.features[0].unit, 'euro');
  // No Gladys unit for Swiss francs: the currency is in the name.
  assert.equal(deviceOf(w, 'vacances').name, 'Vacances Valais (CHF)');
  assert.equal(deviceOf(w, 'vacances').features[0].unit, undefined);
  assert.ok(!JSON.stringify(w.fake.discoveredDevices).includes('@example'), 'no email');
});

test('only the devices added in Gladys get states, as the server computes them', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  assert.equal(w.fake.states.length, 0);
  await createAll(w, (device) => device.external_id.endsWith(':lilas'));
  // The balances of the real server, rounded to the cent.
  assert.equal(last(w, 'lilas', 'balance_4'), 754.24);
  assert.equal(last(w, 'lilas', 'balance_5'), -303.26);
  assert.equal(last(w, 'lilas', 'balance_6'), -305.77);
  // Deactivated, still owing.
  assert.equal(last(w, 'lilas', 'balance_7'), -145.2);
  // Expenses only: the reimbursement of 100 € is not spent money.
  assert.equal(last(w, 'lilas', 'total_spent'), 1368.89);
  // The last one created, whatever its date.
  assert.equal(plain(last(w, 'lilas', 'last_expense')), 'Électricité · 86,40 € · Sam');
  assert.equal(last(w, 'lilas', 'last_expense_amount'), 86.4);
  assert.equal(last(w, 'vacances', 'balance_8'), undefined);
});

test('an unchanged reading publishes nothing, a new balance publishes only what moved', async (t) => {
  const w = await world(t);
  await createAll(w);
  const before = w.fake.states.length;
  await cycle(w);
  assert.equal(w.fake.states.length, before);
  w.api.addBill('lilas', { what: 'Pain', payer: 5, owers: [5, 6], amount: 4 });
  await cycle(w);
  const published = w.fake.states.slice(before).map((state) => state.device_feature_external_id);
  assert.deepEqual(
    published.map((id) => id.split(':').at(-1)).sort(),
    ['balance_5', 'balance_6', 'last_expense', 'last_expense_amount', 'total_spent'].sort(),
  );
});

test('a new expense fires the trigger once, with its details; the first reading fires nothing', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  assert.equal(events(w).length, 0);
  const bill = w.api.addBill('lilas', {
    what: 'Pizza du vendredi',
    payer: 5,
    owers: [4, 5, 6],
    amount: 36.9,
  });
  await cycle(w);
  await cycle(w);
  assert.deepEqual(events(w), [
    {
      key: 'new_expense',
      data: {
        device: deviceOf(w, 'lilas').external_id,
        paid_by: 'Léo',
        description: 'Pizza du vendredi',
        amount: 36.9,
        currency: 'EUR',
        for_whom: 'Camille, Léo et Alex',
        project: 'Coloc des Lilas',
        text: 'Léo a payé « Pizza du vendredi » dans Coloc des Lilas : 36,90 €, pour tout le monde.',
      },
    },
  ]);
  assert.ok(bill.id > 0);
});

test('a reimbursement fires nothing; the trigger speaks the language of the configuration', async (t) => {
  const w = await world(t, { config: { ...TWO_PROJECTS, language: 'en' } });
  w.api.addBill('vacances', {
    what: 'Back',
    payer: 9,
    owers: [8],
    amount: 50,
    type: 'Reimbursement',
  });
  w.api.addBill('vacances', { what: 'Fondue', payer: 10, owers: [10, 11], amount: 64 });
  await cycle(w);
  assert.deepEqual(
    events(w).map((event) => event.data.text),
    ['Alex paid "Fondue" in Vacances Valais: CHF 64.00, for Alex and Sam.'],
  );
});

test('the name given in Gladys names the project in the trigger', async (t) => {
  const w = await world(t);
  await w.fake.deviceCreated({ ...deviceOf(w, 'lilas'), name: 'Coloc' });
  w.api.addBill('lilas', { what: 'Gaz', payer: 4, owers: [4, 5], amount: 20 });
  await cycle(w);
  assert.equal(events(w)[0].data.project, 'Coloc');
});

test('many new expenses at once (an import): the most recent ones fire, not all', async (t) => {
  const w = await world(t);
  for (let i = 0; i < 12; i += 1) {
    w.api.addBill('lilas', { what: `E${i}`, payer: 4, owers: [4, 5], amount: i + 1 });
  }
  await cycle(w);
  assert.deepEqual(
    events(w).map((event) => event.data.description),
    ['E7', 'E8', 'E9', 'E10', 'E11'].slice(-MAX_FIRED_PER_READING),
  );
});

test('a restart fires nothing twice: the highest bill seen is kept under /data', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'gladys-ihatemoney-'));
  const clock = createClock();
  const api = createApi(clock);
  const first = await createWorld({ dataDir, clock, api });
  api.addBill('lilas', { what: 'Gaz', payer: 4, owers: [4, 5], amount: 20 });
  await cycle(first);
  assert.equal(first.fake.sceneEvents.length, 1);
  await first.app.stop();
  const saved = JSON.parse(await readFile(join(dataDir, 'ihatemoney.json'), 'utf8'));
  assert.deepEqual(Object.keys(saved.projects), [`${SERVER} lilas`]);
  assert.ok(!JSON.stringify(saved).includes(CODES.lilas), 'no code under /data');

  api.addBill('lilas', { what: 'Eau', payer: 5, owers: [4, 5], amount: 30 });
  const second = await world(t, { dataDir, clock, api });
  assert.deepEqual(
    second.fake.sceneEvents.map((event) => event.data.description),
    ['Eau'],
  );
});

test('a project without bills: its first expense is news', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  api.projects.lilas.bills = [];
  const w = await world(t, { clock, api });
  await createAll(w);
  assert.equal(last(w, 'lilas', 'last_expense'), '–');
  assert.equal(last(w, 'lilas', 'last_expense_amount'), 0);
  assert.equal(last(w, 'lilas', 'total_spent'), 0);
  api.addBill('lilas', { what: 'Premier', payer: 4, owers: [4, 5], amount: 10 });
  await cycle(w);
  assert.equal(events(w).length, 1);
});

test('a wrong private code: refused, told in the four languages, nothing published', async (t) => {
  const w = await world(t, { config: { ...CONFIG, code_1: 'wrong' } });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.fr, /refuse l'identifiant ou le code privé/);
  assert.deepEqual(Object.keys(w.fake.connectionStatus.message), ['en', 'fr', 'de', 'es']);
  assert.equal(w.fake.discoveredDevices.length, 0);
  // Fixed in the configuration: connected again at once.
  await w.fake.configUpdated(CONFIG);
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.equal(w.fake.discoveredDevices.length, 1);
});

test('the server down: the last values are kept, the status tells it, then recovers', async (t) => {
  const w = await world(t);
  await createAll(w);
  w.api.down = 'network';
  await cycle(w);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.en, /does not answer for Coloc des Lilas/);
  assert.equal(last(w, 'lilas', 'balance_4'), 754.24);
  w.api.down = false;
  await cycle(w);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a page that is not I Hate Money (HTTP 404 on the API) is told as such', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  const request = api.request;
  api.request = (url, options) => request(String(url).replace('/api/', '/nothing/'), options);
  const w = await world(t, { clock, api });
  assert.match(w.fake.connectionStatus.message.en, /does not answer like an I Hate Money server/);
});

test('configuration problems are told, and nothing is requested', async (t) => {
  const cases = [
    [{}, /Enter the address of your I Hate Money server/],
    [{ server_url: 'ftp://192.0.2.10' }, /address of the server is not understood/],
    [{ server_url: SERVER }, /Enter the identifier and the private code of a project/],
    [
      { server_url: SERVER, project_1: 'lilas' },
      /Project 1: the identifier or the private code is missing/,
    ],
  ];
  for (const [config, message] of cases) {
    const w = await world(t, { config });
    assert.equal(w.fake.connectionStatus.connected, false);
    assert.match(w.fake.connectionStatus.message.en, message);
    assert.equal(w.api.requests.length, 0);
  }
});

test('the container reads on its own timer, without onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const clock = createClock();
  const api = createApi(clock);
  const gladys = createFakeGladys({ config: { ...CONFIG, refresh_interval: '15' } });
  const app = registerHandlers(gladys, {
    store: new Store(mkdtempSync(join(tmpdir(), 'gladys-ihatemoney-'))),
    request: api.request,
    now: clock.now,
  });
  t.after(() => app.stop());
  await gladys.connect();
  await app.ready;
  await app.monitor.running;
  const first = api.requests.length;
  t.mock.timers.tick(15 * 60 * 1000);
  await app.monitor.running;
  assert.equal(api.requests.length, first * 2);
});

test('onDeviceCreated publishes the states of the new device and refreshes the widget', async (t) => {
  const w = await world(t);
  const refreshes = w.fake.widgetRefreshes.length;
  w.clock.advance(20000);
  await w.fake.deviceCreated(deviceOf(w, 'lilas'));
  assert.equal(last(w, 'lilas', 'balance_4'), 754.24);
  assert.equal(w.fake.widgetRefreshes.length, refreshes + 1);
});

test('a new participant adds a feature to the device (Gladys proposes "Update")', async (t) => {
  const w = await world(t);
  w.api.projects.lilas.members.push({ id: 12, name: 'Noa', weight: 1, activated: true });
  await cycle(w);
  assert.equal(featureId(deviceOf(w, 'lilas'), 'balance_12') !== undefined, true);
  assert.equal(
    deviceOf(w, 'lilas').features.find((f) => f.external_id.endsWith('balance_12')).name,
    'Noa',
  );
});

test('the server unreachable: the other projects are not waited for once more', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  w.api.down = 'network';
  const before = w.api.requests.length;
  await cycle(w);
  assert.equal(w.api.requests.length, before + 1);
  assert.equal(w.monitor.projects[1].problem, 'unavailable');
});

test('every project removed: the Discover list is emptied', async (t) => {
  const w = await world(t);
  assert.equal(w.fake.discoveredDevices.length, 1);
  await w.fake.configUpdated({ server_url: SERVER });
  assert.equal(w.fake.discoveredDevices.length, 0);
});

test('an answer too large for one project does not stop the reading of the others', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  const request = api.request;
  api.request = async (url, options) => {
    if (String(url).endsWith('/lilas/bills')) {
      const { NetworkError } = await import('../src/http.js');
      throw new NetworkError('Response too large', { code: 'ETOOBIG', maybeSent: true });
    }
    return request(url, options);
  };
  const w = await world(t, { config: TWO_PROJECTS, clock, api });
  assert.equal(w.monitor.projects[1].problem, null);
  assert.ok(deviceOf(w, 'vacances'));
});

test('a configuration saved after a failed start starts the integration', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  const gladys = createFakeGladys({ config: CONFIG });
  const getConfig = gladys.getConfig.bind(gladys);
  let calls = 0;
  gladys.getConfig = async () => {
    // The fake reads it once on connect; the integration's own read fails.
    calls += 1;
    if (calls > 1) {
      throw new Error('unreadable');
    }
    return getConfig();
  };
  const app = registerHandlers(gladys, {
    store: new Store(mkdtempSync(join(tmpdir(), 'gladys-ihatemoney-'))),
    request: api.request,
    timers: false,
    now: clock.now,
  });
  t.after(() => app.stop());
  await gladys.connect();
  await app.ready;
  const refused = await gladys.fake.action('check_now', {});
  assert.equal(refused.success, false);
  gladys.getConfig = getConfig;
  await gladys.fake.configUpdated(CONFIG);
  await app.monitor.running;
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});
