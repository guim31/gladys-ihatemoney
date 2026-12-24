// -----------------------------------------------------------------------------
// Conformity with the Gladys core, on every device discovered from the
// answers of a real I Hate Money server (test/fixtures/ihatemoney: a project
// in euros with a deactivated participant, a project in Swiss francs, without
// a Gladys unit, read through an invitation link), in every feature-name
// language, and with participants named like the other features.
//
// The table (test/fixtures/gladys-feature-table.json) is extracted from the
// core code: a category/type couple missing there shows as "undefined" or
// without icon in Gladys, a poll frequency outside its list is a 400 on
// discovery, a feature without min/max is a 422 on "Add to Gladys".
// Do not loosen this test to make it pass: fix the integration.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TWO_PROJECTS, createApi, createClock, createWorld } from './helpers/world.js';

const table = JSON.parse(
  await readFile(new URL('./fixtures/gladys-feature-table.json', import.meta.url), 'utf8'),
);

// One device per project.
const EXPECTED_DEVICES = 2;

/** Participants named like the features, or alike once cut to 40 characters. */
function tricky(clock) {
  const api = createApi(clock);
  const members = api.projects.lilas.members;
  members[0].name = 'Total dépensé';
  members[1].name = 'total DÉPENSÉ';
  members[2].name = `${'A'.repeat(45)}1`;
  members[3].name = `${'A'.repeat(45)}2`;
  api.projects.vacances.members[0].name = 'Last expense';
  return api;
}

const scenarios = [
  { label: 'default language', config: TWO_PROJECTS },
  { label: 'English names', config: { ...TWO_PROJECTS, language: 'en' } },
  { label: 'German names', config: { ...TWO_PROJECTS, language: 'de' } },
  { label: 'Spanish names', config: { ...TWO_PROJECTS, language: 'es' } },
  { label: 'participants named like the features', config: TWO_PROJECTS, api: tricky },
  {
    label: 'participants named like the features, in English',
    config: { ...TWO_PROJECTS, language: 'en' },
    api: tricky,
  },
];

for (const scenario of scenarios) {
  test(`every discovered device follows the Gladys rules (${scenario.label})`, async () => {
    const clock = createClock();
    const { gladys, app } = await createWorld({
      config: scenario.config,
      clock,
      ...(scenario.api ? { api: scenario.api(clock) } : {}),
    });
    try {
      const devices = gladys.fake.discoveredDevices;
      assert.equal(devices.length, EXPECTED_DEVICES);
      const deviceIds = new Set();

      for (const device of devices) {
        const where = device.name;
        assert.ok(!deviceIds.has(device.external_id), `${where}: duplicate device external_id`);
        deviceIds.add(device.external_id);

        // should_poll: true if and only if poll_frequency is provided, in ms.
        if (device.poll_frequency === undefined) {
          assert.notEqual(device.should_poll, true, `${where}: should_poll without poll_frequency`);
        } else {
          assert.equal(device.should_poll, true, `${where}: poll_frequency without should_poll`);
          assert.ok(
            table.poll_frequencies_ms.includes(device.poll_frequency),
            `${where}: poll_frequency ${device.poll_frequency} is not one of ${table.poll_frequencies_ms}`,
          );
        }

        assert.ok(device.features.length > 0, `${where}: no feature`);
        const externalIds = new Set();
        const names = new Set();
        for (const feature of device.features) {
          const at = `${where} / ${feature.name}`;
          const pair = table.pairs[`${feature.category}/${feature.type}`];
          assert.ok(
            pair,
            `${at}: ${feature.category}/${feature.type} is not a couple Gladys knows`,
          );
          assert.ok(
            pair.label_en && pair.label_fr && pair.icon,
            `${at}: couple without label or icon`,
          );

          assert.equal(typeof feature.min, 'number', `${at}: min must be a number`);
          assert.equal(typeof feature.max, 'number', `${at}: max must be a number`);
          assert.ok(
            Number.isFinite(feature.min) && Number.isFinite(feature.max),
            `${at}: finite min/max`,
          );
          assert.ok(feature.min <= feature.max, `${at}: min > max`);
          assert.equal(typeof feature.read_only, 'boolean', `${at}: read_only must be a boolean`);
          assert.equal(
            typeof feature.has_feedback,
            'boolean',
            `${at}: has_feedback must be a boolean`,
          );
          if (feature.unit !== undefined) {
            assert.ok(table.units.includes(feature.unit), `${at}: unknown unit ${feature.unit}`);
          }

          assert.ok(!externalIds.has(feature.external_id), `${at}: duplicate external_id`);
          externalIds.add(feature.external_id);
          assert.ok(!names.has(feature.name), `${at}: duplicate feature name on the device`);
          names.add(feature.name);
        }
      }
    } finally {
      await app.stop();
    }
  });
}
