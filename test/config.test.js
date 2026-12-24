// -----------------------------------------------------------------------------
// The configuration as typed by the user: the address of the server, the
// projects (identifier and private code, or an invitation link), the choices.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseInvitation, parseServerUrl } from '../src/config.js';

test('parseServerUrl: http(s) only, no /api, no trailing slash, http by default', () => {
  assert.equal(parseServerUrl('http://192.0.2.10:8000/'), 'http://192.0.2.10:8000');
  assert.equal(parseServerUrl(' https://ihatemoney.org/api/ '), 'https://ihatemoney.org');
  assert.equal(parseServerUrl('192.0.2.10:8000'), 'http://192.0.2.10:8000');
  assert.equal(parseServerUrl('https://example.com/budget/'), 'https://example.com/budget');
  for (const bad of ['', 'ftp://192.0.2.10', 'http://user:pass@192.0.2.10', 'http://', null]) {
    assert.equal(parseServerUrl(bad), null, String(bad));
  }
});

test('parseInvitation: the project and the token of an invitation link', () => {
  assert.deepEqual(parseInvitation('https://ihatemoney.org/Coloc/join/WyJjb2xvYyJd.abc'), {
    project: 'coloc',
    token: 'WyJjb2xvYyJd.abc',
  });
  assert.equal(parseInvitation('my-private-code'), null);
  assert.equal(parseInvitation(''), null);
});

test('normalizeConfig: up to three projects, codes or invitation links, no duplicate', () => {
  const config = normalizeConfig({
    server_url: '192.0.2.10:8000',
    project_1: ' Lilas ',
    code_1: 'secret',
    project_2: '',
    code_2: 'http://192.0.2.10:8000/vacances/join/tok.en',
    project_3: 'LILAS',
    code_3: 'again',
    refresh_interval: '15',
    language: 'de',
  });
  assert.deepEqual(config, {
    serverUrl: 'http://192.0.2.10:8000',
    invalidUrl: false,
    projects: [
      { slot: 1, id: 'lilas', code: 'secret' },
      { slot: 2, id: 'vacances', token: 'tok.en' },
    ],
    refreshMinutes: 15,
    language: 'de',
  });
});

test('normalizeConfig: defaults, and what is not understood', () => {
  assert.deepEqual(normalizeConfig(undefined), {
    serverUrl: null,
    invalidUrl: false,
    projects: [],
    refreshMinutes: 5,
    language: 'fr',
  });
  const odd = normalizeConfig({
    server_url: 'gopher://x',
    project_2: 'solo',
    refresh_interval: '1',
    language: 'it',
  });
  assert.equal(odd.invalidUrl, true);
  // An identifier without its code is kept, to be told as incomplete.
  assert.deepEqual(odd.projects, [{ slot: 2, id: 'solo', code: '' }]);
  assert.equal(odd.refreshMinutes, 5);
  assert.equal(odd.language, 'fr');
});
