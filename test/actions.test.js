// -----------------------------------------------------------------------------
// The scene actions and the configuration action against the fake I Hate
// Money. add_expense is always allowed, never sent twice when the outcome is
// uncertain. Every failure is an error (shown in red by Gladys) with its
// message in the four languages; only a success resolves.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMember, parseAmount, splitNames, today } from '../src/actions.js';
import { CONFIG, TWO_PROJECTS, createAll, createWorld, cycle, deviceOf } from './helpers/world.js';

const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  await createAll(w);
  return w;
}

const posts = (w) => w.api.requests.filter((request) => request.method === 'POST');
const add = (w, fields = {}) =>
  w.fake.sceneAction('add_expense', {
    device: deviceOf(w, 'lilas').external_id,
    description: 'Courses',
    amount: '12,50',
    paid_by: 'Camille',
    ...fields,
  });

test('parseAmount: positive amounts with two decimals at most, comma or point', () => {
  assert.equal(parseAmount('12,50'), 12.5);
  assert.equal(parseAmount(' 7 '), 7);
  assert.equal(parseAmount('1 234,5'), 1234.5);
  assert.equal(parseAmount(30), 30);
  for (const bad of ['', '0', '-3', '1.234', '12 €', 'abc', '1e3', null, undefined]) {
    assert.equal(parseAmount(bad), null, String(bad));
  }
});

test('findMember: exact, case aside, then without accents if unique, or by #id', () => {
  const members = [
    { id: 1, name: 'Léo' },
    { id: 2, name: 'Leo' },
    { id: 3, name: 'Chloé' },
  ];
  assert.equal(findMember(members, 'leo').id, 2);
  assert.equal(findMember(members, 'LÉO').id, 1);
  assert.equal(findMember(members, 'chloe').id, 3);
  assert.equal(findMember(members, '#1').id, 1);
  assert.equal(findMember(members, 'Lea'), undefined);
  assert.equal(findMember(members, ''), undefined);
  assert.deepEqual(splitNames(' Camille, Léo ;Alex,, '), ['Camille', 'Léo', 'Alex']);
});

test('today: the day in the time zone of Gladys', () => {
  // 23:30 UTC on the 24th is already the 25th in Paris.
  assert.equal(today(Date.parse('2026-12-24T23:30:00Z')), '2026-12-25');
});

test('add_expense: paid by one, shared by every active participant, dated today', async (t) => {
  const w = await world(t);
  const ack = await add(w);
  assert.equal(ack.success, true);
  const [post] = posts(w);
  assert.equal(post.url.pathname, '/api/projects/lilas/bills');
  assert.equal(post.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(post.body), {
    what: 'Courses',
    payer: 4,
    payed_for: [4, 5, 6],
    amount: 12.5,
    date: '2026-12-24',
    bill_type: 'Expense',
  });
  const { outputs } = plain(ack.data);
  assert.equal(
    outputs.text,
    'Dépense « Courses » de 12,50 € payée par Camille ajoutée dans Coloc des Lilas.',
  );
  assert.equal(outputs.amount, 12.5);
  assert.match(outputs.bill_id, /^\d+$/);
  // Fires no trigger (a scene adding an expense on a new expense would loop)…
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 0);
  // …but the balances follow.
  assert.equal(w.api.projects.lilas.bills[0].what, 'Courses');
});

test('add_expense: for some participants, named loosely', async (t) => {
  const w = await world(t);
  const ack = await add(w, { paid_by: 'leo', for_whom: 'camille, LEO' });
  assert.equal(ack.success, true);
  const body = JSON.parse(posts(w)[0].body);
  assert.equal(body.payer, 5);
  assert.deepEqual(body.payed_for, [4, 5]);
});

test('add_expense: every refusal is red, in four languages, and sends nothing', async (t) => {
  const w = await world(t);
  const cases = [
    [{ description: '  ' }, /description de la dépense est vide/],
    [{ amount: 'douze' }, /montant n'est pas compris/],
    [{ amount: '-5' }, /montant n'est pas compris/],
    [{ paid_by: 'Zoé' }, /Aucun participant nommé « Zoé »/],
    [{ for_whom: 'Camille, Zoé' }, /Aucun participant nommé « Zoé »/],
    [{ paid_by: 'Sam' }, /Sam est désactivé/],
    [{ for_whom: 'Sam' }, /Sam est désactivé/],
    [{ device: 'ext:other:device' }, /Choisissez un projet I Hate Money/],
  ];
  for (const [fields, message] of cases) {
    const ack = await add(w, fields);
    assert.equal(ack.success, false, JSON.stringify(fields));
    assert.match(ack.error.fr, message);
    assert.deepEqual(Object.keys(ack.error), ['en', 'fr', 'de', 'es']);
  }
  assert.equal(posts(w).length, 0);
});

test('add_expense: the same expense twice within two minutes is sent once', async (t) => {
  const w = await world(t);
  assert.equal((await add(w)).success, true);
  const again = await add(w);
  assert.equal(again.success, false);
  assert.match(again.error.en, /just sent/);
  assert.equal(posts(w).length, 1);
  w.clock.advance(3 * 60 * 1000);
  assert.equal((await add(w)).success, true);
  assert.equal(posts(w).length, 2);
});

test('add_expense: an answer lost is never sent again; a refusal can be retried', async (t) => {
  const w = await world(t);
  w.api.create = 'timeout';
  const lost = await add(w);
  assert.equal(lost.success, false);
  assert.match(lost.error.fr, /n'a pas confirmé la dépense/);
  w.api.create = 'ok';
  const retry = await add(w);
  assert.equal(retry.success, false);
  assert.equal(posts(w).length, 1);
  // Created once on the server.
  assert.equal(w.api.projects.lilas.bills.filter((bill) => bill.what === 'Courses').length, 1);

  w.api.create = 'network';
  const refused = await add(w, { description: 'Pain' });
  assert.equal(refused.success, false);
  assert.match(refused.error.en, /did not confirm|refused/);
  w.api.create = 'ok';
  assert.equal((await add(w, { description: 'Pain' })).success, true);
});

test('add_expense: the server refusing the form says which field', async (t) => {
  const w = await world(t);
  // Deactivated on the server since the last reading.
  w.api.projects.lilas.members[0].activated = false;
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /refused the expense: check the payer and the participants/);
});

test('add_expense: a code refused since is told', async (t) => {
  const w = await world(t);
  await w.fake.configUpdated({ ...CONFIG, code_1: 'changed' });
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /refuses the identifier or the private code/);
});

test('read_balances: who owes what, in one project or all those added (Gladys names)', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  let ack = await w.fake.sceneAction('read_balances', { device: deviceOf(w, 'lilas').external_id });
  assert.equal(ack.success, true);
  assert.equal(
    plain(ack.data.outputs.text),
    'Coloc des Lilas : on doit 754,24 € à Camille, Sam doit 145,20 €, Léo doit 303,26 € et Alex doit 305,77 €.',
  );
  ack = await w.fake.sceneAction('read_balances', {});
  assert.match(
    plain(ack.data.outputs.text),
    /^Coloc des Lilas : .+\. Vacances Valais \(CHF\) : on doit 591,70 CHF à Camille/,
  );
});

test('read_balances: a settled project, in English', async (t) => {
  const w = await world(t, { config: { ...CONFIG, language: 'en' } });
  w.api.projects.lilas.bills = [];
  await cycle(w);
  const ack = await w.fake.sceneAction('read_balances', {});
  assert.equal(ack.data.outputs.text, 'Coloc des Lilas: all settled up.');
});

test('check_now: what the projects hold, or the problem in red', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  const ok = await w.fake.action('check_now', {});
  assert.equal(ok.success, true);
  assert.equal(
    ok.data.message.en,
    'Connected to I Hate Money: Coloc des Lilas (4 participant(s), 5 bill(s)) and Vacances Valais (4 participant(s), 2 bill(s)).',
  );
  w.api.down = 502;
  const down = await w.fake.action('check_now', {});
  assert.equal(down.success, false);
  assert.match(down.error.fr, /ne répond pas pour Coloc des Lilas/);
});

test('an expense of the scene action fires nothing, even when its answer is lost', async (t) => {
  const w = await world(t);
  w.api.create = 'timeout';
  assert.equal((await add(w, { description: 'Perdue' })).success, false);
  // Created on the server: the next reading recognizes it.
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 0);
  // And a later expense of someone else still fires.
  w.api.addBill('lilas', { what: 'Gaz', payer: 5, owers: [4, 5], amount: 20 });
  await cycle(w);
  assert.deepEqual(
    w.fake.sceneEvents.map((event) => event.data.description),
    ['Gaz'],
  );
});

test('an expense of the scene action read while its request is in flight fires nothing', async (t) => {
  const w = await world(t);
  const request = w.api.request;
  w.api.request = async (url, options) => {
    const answer = await request(url, options);
    if (options.method === 'POST') {
      // A reading (timer, another scene) runs before the answer is back.
      w.clock.advance(5 * 60 * 1000);
      await w.monitor.runCycle();
    }
    return answer;
  };
  assert.equal((await add(w, { description: 'En vol' })).success, true);
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 0);
  assert.deepEqual(w.monitor.data.pending, []);
});

test('a refused code on one project is told for that project', async (t) => {
  const w = await world(t, { config: { ...TWO_PROJECTS, project_3: 'solo' } });
  w.monitor.projects[1].problem = 'unauthorized';
  const ack = await w.fake.sceneAction('add_expense', {
    device: deviceOf(w, 'vacances').external_id,
    description: 'Fondue',
    amount: '10',
    paid_by: 'Camille',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /private code of the project Vacances Valais/);
});

test('an unconfirmed expense that was not created does not silence the same one entered later', async (t) => {
  const w = await world(t);
  w.api.create = 502;
  assert.equal((await add(w, { description: 'Gaz' })).success, false);
  assert.equal(w.monitor.data.pending.length, 1);
  w.api.create = 'ok';
  // A reading well after the failure, without the expense: never created.
  await cycle(w);
  assert.deepEqual(w.monitor.data.pending, []);
  w.api.addBill('lilas', { what: 'Gaz', payer: 4, owers: [4, 5, 6], amount: 12.5 });
  await cycle(w);
  assert.deepEqual(
    w.fake.sceneEvents.map((event) => event.data.description),
    ['Gaz'],
  );
});

test('the fingerprint of an expense in flight survives a restart', async (t) => {
  const w = await world(t);
  w.api.create = 'timeout';
  await add(w, { description: 'Perdue' });
  await w.store.flush();
  const restarted = await createWorld({ dataDir: w.dataDir, clock: w.clock, api: w.api });
  t.after(() => restarted.app.stop());
  await cycle(restarted);
  assert.equal(restarted.fake.sceneEvents.length, 0);
  assert.deepEqual(restarted.monitor.data.pending, []);
});
