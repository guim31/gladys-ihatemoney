// -----------------------------------------------------------------------------
// The `overview` widget: one project added in Gladys, under the name given in
// Gladys, in the language asked, within the budget of the core, and each
// optional block can be hidden.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { CONFIG, TWO_PROJECTS, createAll, createWorld, deviceOf } from './helpers/world.js';

const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const content = async (w, language = 'en', settings = {}) => {
  const { success, data } = await w.fake.widgetGet('overview', { language, settings });
  assert.equal(success, true);
  return plain(data.content);
};

test('the widget shows the participants, the total spent and the last expense', async (t) => {
  const w = await world(t);
  await createAll(w);
  for (const language of ['en', 'fr', 'de', 'es']) {
    assert.deepEqual(validateWidgetContent(await content(w, language)), [], language);
  }
  const data = await content(w, 'fr');
  assert.deepEqual(data.components[0], {
    type: 'text',
    variant: 'heading',
    text: 'Coloc des Lilas',
  });
  const status = data.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Total dépensé', '1 368,89 €'],
      ['Dernière dépense', 'Électricité · 86,40 € · Sam'],
    ],
  );
  const list = data.components.find((c) => c.type === 'card-list');
  assert.deepEqual(
    list.items.map((item) => [item.title, item.subtitle, item.badge?.text, item.badge?.color]),
    [
      ['Camille', 'à recevoir', '754,24 €', 'success'],
      ['Alex', 'doit', '305,77 €', 'danger'],
      ['Léo', 'doit', '303,26 €', 'danger'],
      ['Sam', 'doit · désactivé', '145,20 €', 'danger'],
    ],
  );
  assert.match(data.components.at(-1).text, /^I Hate Money · Lu le 24\/12 10:00/);
  assert.ok(data.components.filter((c) => c.type === 'text').length <= 2);
});

test('the widget follows its project setting, the name given in Gladys, and hides blocks', async (t) => {
  const w = await world(t, { config: TWO_PROJECTS });
  await createAll(w);
  await w.fake.deviceUpdated({ ...deviceOf(w, 'vacances'), name: 'Valais' });
  const vacances = deviceOf(w, 'vacances').external_id;
  let data = await content(w, 'en', { device: vacances });
  assert.equal(data.components[0].text, 'Valais');
  assert.equal(
    data.components.find((c) => c.type === 'card-list').items[0].badge.text,
    'CHF 591.70',
  );
  data = await content(w, 'en', { device: vacances, show_total: false, show_last_expense: false });
  assert.equal(
    data.components.find((c) => c.type === 'status'),
    undefined,
  );
});

test('the widget without a project added, and before any answer', async (t) => {
  const w = await world(t);
  assert.deepEqual((await content(w, 'es')).components, [
    { type: 'text', variant: 'heading', text: 'Añada un proyecto a Gladys' },
  ]);
  const down = await world(t, { config: { ...CONFIG, code_1: 'wrong' } });
  assert.deepEqual((await content(down, 'de')).components, [
    { type: 'text', variant: 'heading', text: 'I Hate Money antwortet nicht' },
  ]);
});
