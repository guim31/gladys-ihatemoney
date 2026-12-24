// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake I Hate Money serving
// answers recorded from a real server (ihatemoney/ihatemoney image, see
// test/fixtures/ihatemoney: invented names, no real person, code or address),
// a manual clock, a temporary /data, and the integration wired on top through
// registerHandlers. Nothing touches the network.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { NetworkError } from '../../src/http.js';
import { Store } from '../../src/store.js';

process.env.LOG_LEVEL ??= 'silent';
process.env.TZ = 'Europe/Paris';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));

export const SERVER = 'http://192.0.2.10:8000';
export const CODES = { lilas: 'code-lilas', vacances: 'code-vacances' };
export const TOKEN = 'WyJ2YWNhbmNlcyJd.test-signature';
export const CONFIG = {
  server_url: SERVER,
  project_1: 'lilas',
  code_1: CODES.lilas,
};
export const TWO_PROJECTS = {
  ...CONFIG,
  code_2: `${SERVER}/vacances/join/${TOKEN}`,
};

// 24/12/2026 in the morning, Paris time.
export const START = Date.parse('2026-12-24T10:00:00+01:00');

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Fake I Hate Money. `api.down`: 'network' (connection refused, nothing
 * sent), 'timeout' (maybe sent), a status (500, 502) or false. `api.create`:
 * how a new bill is answered: 'ok', 'timeout' (created, the answer lost) or a
 * status. The balances are computed from the bills, as the server does.
 */
export function createApi(clock) {
  const projects = {
    lilas: {
      ...fixture('ihatemoney/lilas-project.json'),
      bills: fixture('ihatemoney/lilas-bills.json'),
    },
    vacances: {
      ...fixture('ihatemoney/vacances-project.json'),
      bills: fixture('ihatemoney/vacances-bills.json'),
    },
  };
  let nextId = 100;
  const api = {
    projects,
    down: false,
    create: 'ok',
    requests: [],

    /** The project as GET /api/projects/<id> answers it, balances computed. */
    projectBody(id) {
      const { bills, ...project } = projects[id];
      const balance = new Map(project.members.map((member) => [member.id, 0]));
      for (const bill of bills) {
        const weights = bill.owers.reduce((sum, ower) => sum + ower.weight, 0);
        balance.set(bill.payer_id, balance.get(bill.payer_id) + bill.converted_amount);
        for (const ower of bill.owers) {
          balance.set(
            ower.id,
            balance.get(ower.id) - (ower.weight * bill.converted_amount) / weights,
          );
        }
      }
      return {
        ...project,
        members: project.members.map((member) => ({ ...member, balance: balance.get(member.id) })),
      };
    },

    /** Adds a bill as the web interface would, now. */
    addBill(projectId, { what, payer, owers, amount, type = 'Expense' }) {
      const project = projects[projectId];
      const people = (ids) =>
        project.members
          .filter((member) => ids.includes(member.id))
          .map(({ id, name, weight, activated }) => ({ id, name, weight, activated }));
      const day = new Date(clock.now()).toISOString().slice(0, 10);
      const bill = {
        id: nextId++,
        payer_id: payer,
        owers: people(owers),
        amount,
        date: day,
        creation_date: day,
        what,
        bill_type: type,
        external_link: '',
        original_currency: project.default_currency,
        converted_amount: amount,
      };
      project.bills.unshift(bill);
      return bill;
    },

    /** POST /bills, checked like the form of the server. */
    postBill(projectId, body) {
      const project = projects[projectId];
      const active = project.members.filter((member) => member.activated).map(({ id }) => id);
      const errors = {};
      if (!String(body.what ?? '').trim()) {
        errors.what = ['This field is required.'];
      }
      if (!active.includes(body.payer)) {
        errors.payer = ['Not a valid choice.'];
      }
      const owers = Array.isArray(body.payed_for) ? body.payed_for : [body.payed_for];
      if (owers.length === 0 || owers.some((id) => !active.includes(id))) {
        errors.payed_for = ['Not a valid choice.'];
      }
      if (typeof body.amount !== 'number' || !Number.isFinite(body.amount)) {
        errors.amount = ['This field is required.'];
      }
      if (body.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
        errors.date = ['Not a valid date value.'];
      }
      if (Object.keys(errors).length > 0) {
        return [400, errors];
      }
      const bill = api.addBill(projectId, {
        what: body.what,
        payer: body.payer,
        owers,
        amount: body.amount,
        type: body.bill_type ?? 'Expense',
      });
      bill.date = body.date ?? bill.date;
      return [201, bill.id];
    },

    authorized(projectId, header = '') {
      if (header === `Bearer ${TOKEN}`) {
        return projectId === 'vacances';
      }
      const basic = /^Basic (.+)$/.exec(header);
      if (!basic) {
        return false;
      }
      const [user, ...rest] = Buffer.from(basic[1], 'base64').toString('utf8').split(':');
      return user.toLowerCase() === projectId && rest.join(':') === CODES[projectId];
    },

    async request(input, options = {}) {
      const url = new URL(input);
      const method = options.method ?? 'GET';
      api.requests.push({ url, method, headers: options.headers ?? {}, body: options.body });
      const write = method === 'POST';
      const mode = write && api.create !== 'ok' ? api.create : api.down;
      const match = /^\/api\/projects\/([^/]+)(\/bills)?$/.exec(url.pathname);
      const projectId = match ? decodeURIComponent(match[1]).toLowerCase() : null;
      if (mode === 'network') {
        throw new NetworkError('Network error (ECONNREFUSED)', {
          code: 'ECONNREFUSED',
          maybeSent: false,
        });
      }
      if (mode === 'timeout') {
        if (write && projectId && api.authorized(projectId, options.headers?.authorization)) {
          // The server got it, the answer was lost.
          api.postBill(projectId, JSON.parse(options.body));
        }
        throw new NetworkError('Timed out after 20000 ms', { code: 'ETIMEDOUT', maybeSent: true });
      }
      if (typeof mode === 'number') {
        return { status: mode, body: '<html>Oops</html>' };
      }
      if (!match) {
        return { status: 404, body: '<!doctype html><title>404 Not Found</title>' };
      }
      if (!projects[projectId] || !api.authorized(projectId, options.headers?.authorization)) {
        return {
          status: 401,
          body: '{"message": "The server could not verify that you are authorized"}',
        };
      }
      if (write) {
        if (!match[2]) {
          return { status: 405, body: '{"message": "Method not allowed"}' };
        }
        const [status, json] = api.postBill(projectId, JSON.parse(options.body));
        return { status, body: JSON.stringify(json) };
      }
      const json = match[2] ? projects[projectId].bills : api.projectBody(projectId);
      return { status: 200, body: JSON.stringify(json) };
    },

    /** The balances of a project, rounded, by member name. */
    balances(projectId) {
      return Object.fromEntries(
        api.projectBody(projectId).members.map((member) => [member.name, round2(member.balance)]),
      );
    },
  };
  return api;
}

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {object} [options.api] from createApi
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = CONFIG,
  devices = [],
  clock = createClock(),
  api = createApi(clock),
  connect = true,
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-ihatemoney-')),
} = {}) {
  const gladys = createFakeGladys({ config, devices });
  const store = new Store(dataDir);
  const app = registerHandlers(gladys, {
    store,
    request: api.request,
    timers: false,
    now: clock.now,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.monitor.running;
  }
  return { gladys, fake: gladys.fake, app, monitor: app.monitor, api, clock, store, dataDir };
}

/** Create the discovered devices in Gladys, as the user would. */
export async function createAll(world, filter = () => true) {
  const devices = world.fake.discoveredDevices.filter(filter);
  for (const device of devices) {
    await world.fake.deviceCreated(device);
  }
  return devices;
}

/** The discovered device of a project. */
export const deviceOf = (world, projectId) =>
  world.fake.discoveredDevices.find((device) =>
    device.external_id.endsWith(`:project:${projectId}`),
  );

/** External id of one feature of a device. */
export const featureId = (device, key) =>
  device.features.find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** Run one refresh cycle, `minutes` later. */
export async function cycle(world, minutes = 5) {
  world.clock.advance(minutes * 60 * 1000);
  await world.monitor.runCycle();
}

/**
 * Capture the integration's log lines at `level` and above (LOG_LEVEL is read
 * at every call). Returns the lines as `{ level, text }`.
 */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
