// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
//
// One I Hate Money server, up to three projects on it. Each project is its
// identifier and its private code, or an invitation link of the project
// (".../<project>/join/<token>"), whose token authenticates instead of the
// private code.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Minutes between two readings. Two requests per project and per reading.
export const REFRESH_INTERVALS = ['2', '5', '15', '30'];

export const MAX_PROJECTS = 3;

export const DEFAULT_CONFIG = {
  server_url: '',
  project_1: '',
  code_1: '',
  project_2: '',
  code_2: '',
  project_3: '',
  code_3: '',
  refresh_interval: '5',
  language: 'fr',
};

const pick = (value, allowed, fallback) =>
  allowed.includes(String(value)) ? Number(value) : Number(fallback);

/**
 * The base URL of the server, without trailing slash nor `/api`, or null when
 * it is not an http(s) URL. A bare host gets `http://` (a server at home).
 */
export function parseServerUrl(text) {
  let value = String(text ?? '').trim();
  if (value === '') {
    return null;
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    value = `http://${value}`;
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api$/, '');
  return `${url.origin}${path}`;
}

/** A project identifier as I Hate Money stores it (lower case), or ''. */
export const normalizeProjectId = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase();

/** The token and the project of an invitation link, or null. */
export function parseInvitation(text) {
  const match = /\/([^/?#\s]+)\/join\/([^/?#\s]+)/.exec(String(text ?? '').trim());
  if (!match) {
    return null;
  }
  try {
    return {
      project: normalizeProjectId(decodeURIComponent(match[1])),
      token: decodeURIComponent(match[2]),
    };
  } catch {
    return null;
  }
}

/** One configured project: `{ slot, id, code }` or `{ slot, id, token }`, or null. */
function projectOf(source, slot) {
  const typedId = normalizeProjectId(source[`project_${slot}`]);
  const secret = String(source[`code_${slot}`] ?? '').trim();
  const invitation = parseInvitation(secret);
  if (invitation) {
    return { slot, id: typedId || invitation.project, token: invitation.token };
  }
  if (typedId === '' && secret === '') {
    return null;
  }
  return { slot, id: typedId, code: secret };
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const typedUrl = String(source.server_url ?? '').trim();
  const projects = [];
  const seen = new Set();
  for (let slot = 1; slot <= MAX_PROJECTS; slot += 1) {
    const project = projectOf(source, slot);
    // The same project twice would publish the same device twice.
    if (project && !(project.id && seen.has(project.id))) {
      seen.add(project.id);
      projects.push(project);
    }
  }
  return {
    serverUrl: parseServerUrl(typedUrl),
    // An address typed but not understood, told apart from no address at all.
    invalidUrl: typedUrl !== '' && parseServerUrl(typedUrl) === null,
    projects,
    refreshMinutes: pick(
      source.refresh_interval,
      REFRESH_INTERVALS,
      DEFAULT_CONFIG.refresh_interval,
    ),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
