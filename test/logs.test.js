// -----------------------------------------------------------------------------
// What the integration writes to `docker logs`: at info, only the lifecycle
// (the start, the server lost and back, a scene trigger, a user action), never
// one line per refresh cycle; a failure that repeats at every cycle is logged
// once, plus one line when it is over. Money is private: no project
// identifier, no code, no token, no name, no amount and no description, even
// at debug.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODES,
  TOKEN,
  TWO_PROJECTS,
  captureLogs,
  createAll,
  createWorld,
  cycle,
  deviceOf,
} from './helpers/world.js';

const strip = (line) => line.text.replace(/^\[[^\]]+\] /, '');

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

test('the start is one info line', async (t) => {
  const lines = captureLogs(t, 'info');
  await world(t);
  assert.deepEqual(lines.map(strip), [
    '[INFO] [ihatemoney] Started: 1 project(s) read every 5 min',
  ]);
});

test('normal refresh cycles write nothing at info', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  await createAll(w);
  const lines = captureLogs(t, 'info');
  w.api.addBill('lilas', { what: 'Remb.', payer: 5, owers: [4], amount: 3, type: 'Reimbursement' });
  for (let i = 0; i < 4; i += 1) {
    await cycle(w);
  }
  assert.deepEqual(lines, []);
});

test('a scene trigger is one info line, with the bill id only', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  const bill = w.api.addBill('lilas', { what: 'Gaz', payer: 4, owers: [4, 5], amount: 20 });
  await cycle(w);
  assert.deepEqual(lines.map(strip), [
    `[INFO] [ihatemoney] Scene trigger: new expense #${bill.id} in project 1`,
  ]);
});

test('the server down at every cycle: one warning, then one line at recovery', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  w.api.down = 502;
  for (let i = 0; i < 4; i += 1) {
    await cycle(w);
  }
  assert.deepEqual(lines.map(strip), [
    '[WARN] [ihatemoney] Project 1: I Hate Money answered HTTP 502',
  ]);
  w.api.down = false;
  await cycle(w);
  assert.deepEqual(lines.slice(1).map(strip), [
    '[INFO] [ihatemoney] Project 1: I Hate Money answers again',
  ]);
});

test('even at debug: no identifier, code, token, name, amount nor description', async (t) => {
  const lines = captureLogs(t, 'debug');
  const w = await world(t, { config: TWO_PROJECTS });
  await createAll(w);
  w.api.addBill('lilas', { what: 'Pizza', payer: 5, owers: [4, 5], amount: 36.9 });
  await cycle(w);
  const lilas = deviceOf(w, 'lilas').external_id;
  const fields = { device: lilas, description: 'Loyer', amount: '33,33', paid_by: 'Camille' };
  await w.fake.sceneAction('add_expense', fields);
  w.api.create = 'timeout';
  await w.fake.sceneAction('add_expense', { ...fields, description: 'Gaz', amount: '44,44' });
  w.api.create = 400;
  await w.fake.sceneAction('add_expense', { ...fields, description: 'Eau', amount: '55,55' });
  await w.fake.sceneAction('read_balances', {});
  await w.fake.action('check_now', {});
  w.api.down = 'network';
  await cycle(w);
  await w.fake.configUpdated({ ...TWO_PROJECTS, code_1: 'wrong-code' });
  const text = lines.map(strip).join('\n');
  assert.ok(lines.length > 5);
  for (const secret of [
    CODES.lilas,
    CODES.vacances,
    TOKEN,
    'wrong-code',
    '192.0.2.10',
    'lilas',
    'vacances',
    'Coloc',
    'Camille',
    'Léo',
    'Pizza',
    'Loyer',
    'Gaz',
    'Eau',
    '33',
    '44',
    '36.9',
    '754',
    'example.com',
  ]) {
    assert.ok(!text.includes(secret), `"${secret}" in the logs`);
  }
});
