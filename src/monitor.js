// -----------------------------------------------------------------------------
// The monitor: reads every configured project every `refresh_interval`
// minutes (the project, then its bills), publishes one device per project and
// its states, fires the scene trigger and serves the widget and the actions.
//
// Devices are published with should_poll: false: the container runs its own
// timer (the core polls one minute at most, and see the 5.2.0 trap in
// CLAUDE.md). Only the devices added in Gladys get states.
//
// Scene trigger `new_expense`: an expense whose id is above the highest id
// seen in the project at the previous reading (I Hate Money numbers the bills
// in order, across the whole server). The first reading of a project is the
// starting point: nothing before it is news. The reimbursements, and the
// expenses added by the scene action of this integration (a scene adding an
// expense on a new expense would loop), fire nothing. The highest id seen is
// kept under /data: a restart fires nothing twice.
//
// Money is private: the logs only hold slots ("project 1"), bill ids, counts
// and kinds of errors, never a project identifier, a code, a name, an amount
// or a description.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { buildDevice, balanceKey, projectIds } from './devices.js';
import { BILL_TYPES, IhmClient, IhmError, round2 } from './ihatemoney.js';
import { PHRASES, STATUS, clip, formatAmount, formatList, render } from './texts.js';

const logger = createLogger({ name: 'ihatemoney' });

export const WIDGET_KEY = 'overview';
export const TRIGGERS = { EXPENSE: 'new_expense' };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEFAULT_TIMINGS = {
  heartbeatMs: 12 * HOUR,
  // requestWidgetRefresh is rate-limited to one call every 10 s by the core.
  widgetRefreshMs: 10000,
};

// A reading finding more new expenses than this (an import, a long stop)
// fires the most recent ones only: a scene per expense would flood.
export const MAX_FIRED_PER_READING = 5;
const CREATED_DAYS = 7;
const SERVER_DOWN = new Set([
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
]);
// An unconfirmed expense of the scene action missing from a reading that starts
// this long after the failure was not created: its fingerprint is dropped.
const FAILED_GRACE_MS = 60 * 1000;
// How long an expense of the scene action not confirmed yet is expected in a reading.
const PENDING_MS = DAY;

export class Monitor {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK fake)
   * @param {object} options.store see src/store.js
   * @param {Function} [options.request] httpRequest (the tests pass a fake server)
   * @param {boolean} [options.timers] false: no background timer (tests drive the cycles)
   * @param {Function} [options.now] clock in ms
   * @param {object} [options.timings] overrides of DEFAULT_TIMINGS
   */
  constructor({ gladys, store, request, timers = true, now, timings }) {
    this.gladys = gladys;
    this.store = store;
    this.request = request;
    this.timers = timers;
    this.now = now ?? (() => Date.now());
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.config = null;
    this.data = emptyData();
    // One entry per configured project: { slot, config, client, project, summary, problem, lastSuccessAt }.
    this.projects = [];
    // A problem of the configuration itself (no server, address not understood, no project).
    this.configProblem = null;
    this.lastCycleAt = -Infinity;
    // The recent add_expense requests (src/actions.js), against a scene run twice.
    this.attempts = [];
    this.discovered = null;
    // Whether the last list published held devices (an empty one clears it).
    this.publishedDevices = false;
    this.statusMessage = undefined;
    this.cycleTimer = null;
    this.running = null;
    this.lastRefreshAt = -Infinity;
    this.refreshTimer = null;
    this.signature = null;
    this.stopped = false;
    // Keys of the failures already logged, so a repeated one is not logged again.
    this.failing = new Set();
  }

  /** Log a failure once (warn or error), then at debug until `recovered(key)`. */
  failed(key, level, message) {
    if (this.failing.has(key)) {
      logger.debug(message);
      return;
    }
    this.failing.add(key);
    logger[level](message);
  }

  /** One line when a failure logged by `failed(key)` is over. */
  recovered(key, message) {
    if (this.failing.delete(key)) {
      logger.info(message);
    }
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    const saved = await this.store.load();
    if (saved?.version === 1) {
      const object = (value) =>
        value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      this.data = {
        ...emptyData(),
        projects: object(saved.projects),
        created: object(saved.created),
        pending: Array.isArray(saved.pending)
          ? saved.pending.filter(
              (item) => typeof item?.key === 'string' && Number.isFinite(item.at),
            )
          : [],
      };
    }
    this.configure(config);
    logger.info(
      `Started: ${this.projects.length} project(s) read every ${config.refreshMinutes} min`,
    );
    this.schedule();
    this.runCycle();
  }

  configure(config) {
    this.config = config;
    this.configProblem = !config.serverUrl
      ? config.invalidUrl
        ? 'invalidUrl'
        : 'noServer'
      : config.projects.length === 0
        ? 'noProject'
        : null;
    if (this.configProblem) {
      logger.warn(`Configuration incomplete (${this.configProblem})`);
    }
    const previous = this.projects;
    this.projects = config.projects.map((entry) => {
      const complete = entry.id && (entry.code || entry.token);
      const same = previous.find(
        (old) => connectionOf(old.config, old.serverUrl) === connectionOf(entry, config.serverUrl),
      );
      return {
        slot: entry.slot,
        config: entry,
        serverUrl: config.serverUrl,
        client:
          complete && config.serverUrl
            ? new IhmClient({
                serverUrl: config.serverUrl,
                project: entry,
                ...(this.request ? { request: this.request } : {}),
              })
            : null,
        // The same project on the same server keeps its last values, even
        // under a new code: they are still its values.
        project: same?.project ?? null,
        summary: same?.summary ?? null,
        lastSuccessAt: same?.lastSuccessAt ?? null,
        problem: complete ? null : 'incomplete',
      };
    });
  }

  /** Reconnection: Gladys may have restarted, publish everything again. */
  async resync(config) {
    if (JSON.stringify(config) !== JSON.stringify(this.config)) {
      // The configuration changed while Gladys was away.
      await this.reconfigure(config);
      return;
    }
    this.discovered = null;
    await this.publishDiscovered();
    this.statusMessage = undefined;
    await this.updateConnectionStatus();
    this.gladys.forgetPublishedStates?.();
    await this.publishStates();
    this.requestRefresh();
  }

  async reconfigure(config) {
    await this.running;
    for (const key of [...this.failing]) {
      if (key.startsWith('project')) {
        this.failing.delete(key);
      }
    }
    logger.info('Configuration saved');
    this.configure(config);
    // The language or the projects may have changed: the devices again.
    this.discovered = null;
    this.signature = null;
    this.schedule();
    await this.runCycle();
    this.requestRefresh();
  }

  async stop() {
    this.stopped = true;
    clearInterval(this.cycleTimer);
    clearTimeout(this.refreshTimer);
    this.cycleTimer = null;
    await this.running?.catch(() => {});
    await this.store.flush();
  }

  schedule() {
    if (!this.timers || this.stopped) {
      return;
    }
    clearInterval(this.cycleTimer);
    this.cycleTimer = setInterval(() => this.runCycle(), this.config.refreshMinutes * MINUTE);
    this.cycleTimer.unref?.();
  }

  // --- Devices ----------------------------------------------------------------

  /** The projects read at least once, with the external ids of their device. */
  entries() {
    return this.projects
      .filter((entry) => entry.project)
      .map((entry) => ({ ...entry, ids: projectIds(this.gladys, entry.project.id) }));
  }

  /** The device added in Gladys with this external id, or undefined. */
  gladysDevice(externalId) {
    return (this.gladys.devices ?? []).find((device) => device.external_id === externalId);
  }

  isCreated(externalId) {
    return this.gladysDevice(externalId) !== undefined;
  }

  /** The projects whose device is added in Gladys, with the name given in Gladys. */
  created() {
    return this.entries()
      .filter((entry) => this.isCreated(entry.ids.device))
      .map((entry) => ({ ...entry, name: this.gladysDevice(entry.ids.device).name }));
  }

  /** The entry of the project whose device has this external id, or undefined. */
  entryOf(externalId) {
    return this.entries().find((entry) => entry.ids.device === externalId);
  }

  owns(externalId) {
    return this.entryOf(externalId) !== undefined;
  }

  // --- Cycles -----------------------------------------------------------------

  runCycle() {
    if (this.running || this.stopped) {
      return this.running;
    }
    this.running = this.cycle()
      .catch((err) => this.failed('cycle', 'error', `Refresh cycle failed: ${err.message}`))
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  async cycle() {
    const now = this.now();
    this.lastCycleAt = now;
    if (!this.configProblem) {
      let unreachable = null;
      for (const entry of this.projects) {
        if (!entry.client) {
          continue;
        }
        if (unreachable) {
          // The same server: not waited for once more.
          entry.problem = unreachable;
          continue;
        }
        const err = await this.readProject(entry, now);
        // The server itself out of reach (not an answer too large or cut, which is the project's).
        if (err?.kind === 'network' && SERVER_DOWN.has(err.code)) {
          unreachable = entry.problem;
        }
      }
    }
    this.recovered('cycle', 'Refresh cycles work again');
    this.prune(now);
    this.store.save(this.data);
    await this.publishDiscovered();
    await this.publishStates();
    await this.updateConnectionStatus();
    const signature = JSON.stringify(
      this.entries().map(({ project, summary }) => [project, summary]),
    );
    if (signature !== this.signature) {
      this.signature = signature;
      this.requestRefresh();
    }
  }

  /** One reading of a project: the project, then its bills. */
  async readProject(entry, now) {
    const key = `project${entry.slot}`;
    let project;
    let bills;
    try {
      project = await entry.client.project();
      bills = await entry.client.bills();
    } catch (err) {
      entry.problem = problemOf(err);
      this.failed(key, 'warn', `Project ${entry.slot}: ${err.message}`);
      return err;
    }
    entry.problem = null;
    entry.lastSuccessAt = this.now();
    this.recovered(key, `Project ${entry.slot}: I Hate Money answers again`);
    entry.project = project;
    entry.summary = summarize(project, bills);
    logger.debug(
      `Project ${entry.slot}: ${project.members.length} participants, ${bills.length} bills`,
    );
    await this.checkBills(entry, bills, now);
    return null;
  }

  async publishDiscovered() {
    if (!this.config) {
      return;
    }
    const devices = this.entries().map((entry) =>
      buildDevice(this.gladys, entry.project, this.config.language),
    );
    // No device at all: published once (empty) only to clear an older list.
    if (devices.length === 0 && !this.publishedDevices) {
      return;
    }
    const signature = JSON.stringify(devices);
    if (signature === this.discovered) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.discovered = signature;
      this.publishedDevices = devices.length > 0;
      this.recovered('discovery', 'Publishing the devices works again');
    } catch (err) {
      this.failed('discovery', 'warn', `Publishing the devices failed: ${err.message}`);
    }
  }

  /** The text of the last expense: "Groceries · 42,50 € · Camille", or null. */
  lastExpenseText(entry, language = this.config.language) {
    const last = entry.summary?.lastExpense;
    if (!last) {
      return null;
    }
    const amount = formatAmount(last.amount, last.currency ?? entry.project.currency, language);
    return clip(`${last.what || '…'} · ${amount} · ${last.payer}`, 100);
  }

  /** The states of one project. */
  statesOf(entry) {
    const { ids, project, summary } = entry;
    const states = project.members.map((member) => ({
      device_feature_external_id: ids.feature(balanceKey(member.id)),
      state: member.balance,
    }));
    states.push({
      device_feature_external_id: ids.feature('total_spent'),
      state: summary.totalSpent,
    });
    const last = summary.lastExpense;
    states.push({
      device_feature_external_id: ids.feature('last_expense'),
      // A text state is never empty, or Gladys ignores it.
      text: this.lastExpenseText(entry) ?? '–',
    });
    states.push({
      device_feature_external_id: ids.feature('last_expense_amount'),
      // No expense left (all deleted): 0, not the amount of a deleted one.
      state: last ? last.converted : 0,
    });
    return states;
  }

  async publishStates() {
    const states = this.entries()
      .filter(({ ids }) => this.isCreated(ids.device))
      .flatMap((entry) => this.statesOf(entry));
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.recovered('publish', 'Publishing the states works again');
    } catch (err) {
      // Sent again at the next cycle (the SDK forgets what Gladys refused).
      this.failed('publish', 'warn', `Publishing the states failed: ${err.message}`);
    }
  }

  /** The first problem, as a multi-language message, or null. */
  problemMessage() {
    if (this.configProblem) {
      return render(STATUS, this.configProblem);
    }
    const entry = this.projects.find((item) => item.problem);
    if (!entry) {
      return null;
    }
    const project = entry.project?.name || entry.config.id || `#${entry.slot}`;
    return render(STATUS, entry.problem, { slot: entry.slot, project });
  }

  async updateConnectionStatus() {
    const message = this.problemMessage();
    const connected = message === null && this.projects.some((entry) => entry.lastSuccessAt);
    const key = JSON.stringify([connected, message]);
    if (key === this.statusMessage) {
      return;
    }
    this.statusMessage = key;
    await this.gladys.setConnectionStatus(connected, message ?? undefined).catch(() => {});
  }

  // --- New expenses and the scene trigger ------------------------------------------

  async checkBills(entry, bills, now) {
    const key = storeKey(entry.serverUrl, entry.project.id);
    const known = this.data.projects[key];
    const maxId = bills.reduce((max, bill) => Math.max(max, bill.id), 0);
    if (!known || !Number.isInteger(known.highWater)) {
      // The first reading of this project: the starting point.
      this.data.projects[key] = { highWater: maxId, seenAt: now };
      return;
    }
    const fresh = bills
      .filter(
        (bill) =>
          bill.id > known.highWater &&
          bill.type === BILL_TYPES.EXPENSE &&
          this.data.created[bill.id] === undefined,
      )
      .sort((a, b) => a.id - b.id)
      .filter((bill) => {
        // An expense of the scene action whose answer is not back (in flight,
        // or lost): recorded as such, it fires nothing.
        const id = expenseKey(entry.project.id, bill.payerId, bill.amount, bill.what, bill.owerIds);
        const pending = this.data.pending.find((item) => item.key === id);
        if (!pending) {
          return true;
        }
        this.data.pending = this.data.pending.filter((item) => item !== pending);
        this.data.created[bill.id] = now;
        return false;
      });
    // The server answered after these failed requests, without their expense:
    // never created, they must not silence the same expense entered later.
    this.data.pending = this.data.pending.filter(
      (item) =>
        item.project !== entry.project.id ||
        !Number.isFinite(item.failedAt) ||
        now - item.failedAt < FAILED_GRACE_MS,
    );
    this.data.projects[key] = { highWater: Math.max(known.highWater, maxId), seenAt: now };
    if (fresh.length > MAX_FIRED_PER_READING) {
      logger.info(
        `Project ${entry.slot}: ${fresh.length} new expenses at once, the ${MAX_FIRED_PER_READING} most recent fire the trigger`,
      );
    }
    for (const bill of fresh.slice(-MAX_FIRED_PER_READING)) {
      await this.fireExpense(entry, bill);
    }
  }

  async fireExpense(entry, bill) {
    const language = this.config.language;
    const { project } = entry;
    const name = (id) => project.members.find((member) => member.id === id)?.name ?? `#${id}`;
    const currency = bill.currency ?? project.currency;
    const owers = bill.owerIds.map(name);
    const device = projectIds(this.gladys, project.id).device;
    const projectName = this.gladysDevice(device)?.name || project.name;
    const active = project.members.filter((member) => member.activated);
    const everyone =
      active.length > 1 &&
      bill.owerIds.length === active.length &&
      active.every((member) => bill.owerIds.includes(member.id));
    const forWhom = everyone ? PHRASES[language].everyone : formatList(owers, language);
    // Ids only: names, descriptions and amounts stay out of the logs.
    logger.info(`Scene trigger: new expense #${bill.id} in project ${entry.slot}`);
    try {
      await this.gladys.publishSceneEvent(TRIGGERS.EXPENSE, {
        device,
        paid_by: name(bill.payerId),
        description: clip(bill.what, 500),
        amount: bill.amount,
        currency: currency ?? '',
        for_whom: clip(formatList(owers, language), 500),
        project: clip(projectName, 200),
        text: PHRASES[language].newExpense({
          payer: name(bill.payerId),
          what: clip(bill.what, 200),
          project: clip(projectName, 100),
          amount: formatAmount(bill.amount, currency, language),
          owers: clip(forWhom, 300),
        }),
      });
      this.recovered('scene', 'Scene triggers work again');
    } catch (err) {
      // Not fired again: an expense is news once, and the next one will come.
      this.failed('scene', 'warn', `Firing the scene trigger failed: ${err.message}`);
    }
  }

  /** Forgets what is too old to matter. */
  prune(now) {
    this.data.pending = this.data.pending.filter((item) => now - item.at < PENDING_MS);
    this.data.created = Object.fromEntries(
      Object.entries(this.data.created).filter(([, at]) => now - at < CREATED_DAYS * DAY),
    );
  }

  // --- Gladys events --------------------------------------------------------------

  async onDeviceCreated(device) {
    if (!this.owns(device?.external_id)) {
      return;
    }
    // The SDK forgot the states of the device: everything is published again.
    await this.publishStates();
    this.requestRefresh();
  }

  /** onPoll fallback: should_poll is false, but a Gladys polling anyway gets an answer. */
  async poll(device) {
    if (!this.owns(device?.external_id)) {
      return;
    }
    if (this.now() - this.lastCycleAt >= (this.config.refreshMinutes * MINUTE) / 2) {
      await this.runCycle();
    } else {
      await this.publishStates();
    }
  }

  /** Waits for the reading in progress, and reads again if the last one is too old (or `force`). */
  async fresh(force = false) {
    await this.running;
    if (force || this.now() - this.lastCycleAt >= this.config.refreshMinutes * MINUTE) {
      await this.runCycle();
    }
  }

  // --- Widget -------------------------------------------------------------------

  requestRefresh() {
    if (this.stopped) {
      return;
    }
    const now = this.now();
    const wait = this.lastRefreshAt + this.timings.widgetRefreshMs - now;
    if (wait <= 0) {
      this.lastRefreshAt = now;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } else if (this.timers && !this.refreshTimer) {
      this.refreshTimer = setTimeout(() => {
        this.refreshTimer = null;
        this.requestRefresh();
      }, wait);
      this.refreshTimer.unref?.();
    }
  }
}

/** The total spent and the last expense of a project, from its bills. */
export function summarize(project, bills) {
  const expenses = bills.filter((bill) => bill.type === BILL_TYPES.EXPENSE);
  const totalSpent = round2(expenses.reduce((sum, bill) => sum + bill.converted, 0));
  // The most recently created: the highest id (the date can be in the past).
  const last = expenses.reduce((best, bill) => (!best || bill.id > best.id ? bill : best), null);
  const name = (id) => project.members.find((member) => member.id === id)?.name ?? `#${id}`;
  return {
    bills: bills.length,
    totalSpent,
    lastExpense: last
      ? {
          id: last.id,
          what: clip(last.what, 200),
          amount: last.amount,
          currency: last.currency,
          converted: last.converted,
          payer: name(last.payerId),
        }
      : null,
  };
}

/** What identifies a project: its server and its identifier (not its credentials). */
const connectionOf = (entry, serverUrl) => JSON.stringify([serverUrl, entry.id]);

/** The key of a project under /data. */
const storeKey = (serverUrl, projectId) => `${serverUrl} ${projectId}`;

/** The STATUS key of a failed reading. */
export function problemOf(err) {
  if (err instanceof IhmError) {
    if (err.kind === 'unauthorized') {
      return 'unauthorized';
    }
    if (['notFound', 'badAnswer', 'invalid'].includes(err.kind)) {
      return 'badAnswer';
    }
  }
  return 'unavailable';
}

function emptyData() {
  return { version: 1, projects: {}, created: {}, pending: [] };
}

/** What identifies an expense: project, payer, amount, description, participants. */
export const expenseKey = (projectId, payerId, amount, what, owerIds) =>
  JSON.stringify([
    String(projectId),
    payerId,
    Math.round(Number(amount) * 100),
    String(what).trim().toLowerCase(),
    [...owerIds].sort((a, b) => a - b),
  ]);
