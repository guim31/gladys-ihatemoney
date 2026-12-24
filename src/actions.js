// -----------------------------------------------------------------------------
// The scene actions `add_expense` and `read_balances`, and the configuration
// action `check_now`. A failure throws an ActionFailure (shown in red by
// Gladys); only a real success resolves.
//
// add_expense is always allowed: adding an expense is the normal use of a
// project, and anyone with its private code can do it in the web interface.
// Two guards remain:
//   - the same expense twice within two minutes is refused (a scene run twice);
//   - a request that may have reached the server without a clear answer
//     (timeout, connection cut, HTTP 5xx) is never sent again: the user is
//     told to check the project.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { expenseKey } from './monitor.js';
import {
  ActionFailure,
  PHRASES,
  STATUS,
  clip,
  fail,
  formatAmount,
  formatList,
  render,
} from './texts.js';

const logger = createLogger({ name: 'ihatemoney-actions' });

export const SCENE_ACTIONS = { ADD_EXPENSE: 'add_expense', BALANCES: 'read_balances' };
export const CONFIG_ACTION = 'check_now';

const DUPLICATE_MS = 2 * 60 * 1000;
const MAX_DESCRIPTION = 200;
// The first reading, at boot, is waited for this long at most.
const BOOT_WAIT_MS = 10_000;

/** "12", "12.5", "12,50" → 12.5; null when it is not a positive amount with 2 decimals at most. */
export function parseAmount(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  const amount = Number(text);
  return amount > 0 ? amount : null;
}

/** Lower case, without accents, for matching a name typed in a scene. */
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase();

/**
 * The participant of a project named `text` ("Léo", "leo", "#5"), or
 * undefined. An exact match (case aside) first, then a unique one without
 * accents.
 */
export function findMember(members, text) {
  const typed = String(text ?? '').trim();
  const byId = /^#(\d+)$/.exec(typed);
  if (byId) {
    return members.find((member) => member.id === Number(byId[1]));
  }
  const lower = typed.toLowerCase();
  const exact = members.filter((member) => member.name.trim().toLowerCase() === lower);
  if (exact.length === 1) {
    return exact[0];
  }
  const loose = members.filter((member) => fold(member.name) === fold(typed));
  return loose.length === 1 ? loose[0] : undefined;
}

/** The names typed in a list: "Camille, Léo; Alex". */
export const splitNames = (text) =>
  String(text ?? '')
    .split(/[,;\n]/)
    .map((name) => name.trim())
    .filter(Boolean);

/** Today in the time zone of Gladys (TZ): "2026-12-24". */
export function today(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The project of a device field, read, or the reason it cannot be used, thrown. */
async function projectOf(monitor, externalId) {
  // At boot, the first reading may still run: waited for, a few seconds at most.
  await Promise.race([
    monitor.running,
    new Promise((resolve) => setTimeout(resolve, BOOT_WAIT_MS).unref()),
  ]);
  const entry = monitor.entryOf(externalId);
  if (!entry) {
    fail('notProject');
  }
  // The last values are good enough to find the participants, but not a refused code.
  if (entry.problem === 'unauthorized' || entry.problem === 'incomplete') {
    throw new ActionFailure(
      render(STATUS, entry.problem, { slot: entry.slot, project: entry.project.name }),
    );
  }
  return entry;
}

/** Scene action: an expense paid by one participant for some (or all) of the others. */
export async function addExpense(monitor, fields = {}) {
  const what = clip(String(fields.description ?? '').trim(), MAX_DESCRIPTION);
  if (what === '') {
    fail('noDescription');
  }
  const amount = parseAmount(fields.amount);
  if (amount === null) {
    fail('badAmount');
  }
  const entry = await projectOf(monitor, fields.device);
  const { project } = entry;
  const projectName = clip(project.name, 100);
  const payer = findMember(project.members, fields.paid_by);
  if (!payer) {
    fail('unknownPayer', {
      name: clip(String(fields.paid_by ?? '').trim() || '…', 60),
      project: projectName,
    });
  }
  const typed = splitNames(fields.for_whom);
  const owers = [];
  for (const name of typed) {
    const member = findMember(project.members, name);
    if (!member) {
      fail('unknownParticipant', { name: clip(name, 60), project: projectName });
    }
    if (!owers.includes(member)) {
      owers.push(member);
    }
  }
  if (typed.length === 0) {
    // Empty: every participant still active.
    owers.push(...project.members.filter((member) => member.activated));
  }
  const inactive = [payer, ...owers].find((member) => !member.activated);
  if (inactive) {
    fail('inactive', { name: clip(inactive.name, 60), project: projectName });
  }

  // Checks and record without any await in between: the same scene run twice
  // at the same time cannot send it twice.
  const now = monitor.now();
  const key = expenseKey(
    project.id,
    payer.id,
    amount,
    what,
    owers.map((member) => member.id),
  );
  monitor.attempts = (monitor.attempts ?? []).filter((attempt) => now - attempt.at < DUPLICATE_MS);
  if (monitor.attempts.some((attempt) => attempt.key === key)) {
    logger.warn(`Add expense in project ${entry.slot}: refused, the same one was just sent`);
    fail('duplicate');
  }
  const attempt = { key, at: now };
  monitor.attempts.push(attempt);
  // In flight until the answer, and kept when unconfirmed: the reading that
  // finds this expense (during the request, or after a lost answer) records
  // it as added by a scene, and fires nothing.
  const pending = { key, project: project.id, at: now };
  monitor.data.pending.push(pending);
  // On disk before the answer: a restart during the request keeps it.
  monitor.store.save(monitor.data);
  const forget = () => {
    monitor.data.pending = monitor.data.pending.filter((item) => item !== pending);
  };

  let id;
  try {
    id = await entry.client.addBill({
      what,
      payer: payer.id,
      payedFor: owers.map((member) => member.id),
      amount,
      date: today(now),
    });
  } catch (err) {
    const kind = err.kind ?? 'error';
    if (err.maybeSent !== false) {
      // Kept in the attempts: the same expense stays refused for two minutes.
      logger.warn(`Add expense in project ${entry.slot}: not confirmed (${kind}), not sent again`);
      pending.failedAt = monitor.now();
      monitor.store.save(monitor.data);
      fail('uncertain');
    }
    // Certainly not created: it may be sent again at once.
    monitor.attempts = monitor.attempts.filter((item) => item !== attempt);
    forget();
    logger.warn(`Add expense in project ${entry.slot}: refused (${kind})`);
    if (kind === 'unauthorized') {
      fail('unauthorized', { slot: entry.slot, project: projectName }, STATUS);
    }
    fail('refused');
  }
  // Fires no "new expense" trigger: a scene adding an expense on one would loop.
  forget();
  monitor.data.created[id] = now;
  monitor.store.save(monitor.data);
  logger.info(`Expense #${id} added in project ${entry.slot} by a scene`);
  // The balances move: read them again, without making the scene wait.
  monitor.runCycle();
  const language = monitor.config.language;
  return {
    text: PHRASES[language].added({
      what,
      amount: formatAmount(amount, project.currency, language),
      payer: payer.name,
      project: projectName,
    }),
    bill_id: String(id),
    amount,
  };
}

/** The sentence of the balances of one project. */
export function balancesSentence(entry, language, name = entry.project.name) {
  const phrases = PHRASES[language];
  const { project } = entry;
  const owing = project.members
    .filter((member) => Math.abs(member.balance) >= 0.01)
    .sort((a, b) => b.balance - a.balance);
  if (owing.length === 0) {
    return phrases.settled({ project: name });
  }
  const list = owing.map((member) =>
    (member.balance > 0 ? phrases.owed : phrases.owes)({
      name: member.name,
      amount: formatAmount(Math.abs(member.balance), project.currency, language),
    }),
  );
  return phrases.balances({ project: name, list: formatList(list, language) });
}

/** Scene action: who owes what, in one project or every project added. */
export async function readBalances(monitor, fields = {}) {
  await monitor.fresh();
  const language = monitor.config.language;
  let entries;
  if (fields.device) {
    const entry = monitor.entryOf(fields.device);
    if (!entry) {
      fail('notProject');
    }
    entries = [
      { ...entry, name: monitor.gladysDevice(entry.ids.device)?.name || entry.project.name },
    ];
  } else {
    entries = monitor.created();
    if (entries.length === 0) {
      fail('notProject');
    }
  }
  const refused = entries.find((entry) => entry.problem === 'unauthorized');
  if (refused) {
    throw new ActionFailure(
      render(STATUS, 'unauthorized', { slot: refused.slot, project: refused.project.name }),
    );
  }
  return {
    text: entries.map((entry) => balancesSentence(entry, language, entry.name)).join(' '),
  };
}

/** Configuration action: a reading now, and what the projects hold, in every language. */
export async function checkNow(monitor) {
  await monitor.fresh(true);
  const problem = monitor.problemMessage();
  if (problem) {
    logger.info('Connection test: failed');
    throw new ActionFailure(problem);
  }
  const entries = monitor.entries();
  if (entries.length === 0) {
    throw new ActionFailure(render(STATUS, 'noProject'));
  }
  logger.info('Connection test: I Hate Money answers');
  return Object.fromEntries(
    Object.entries(STATUS).map(([language, table]) => {
      const projects = entries.map((entry) =>
        table.project({
          name: entry.project.name,
          members: entry.project.members.length,
          bills: entry.summary.bills,
        }),
      );
      return [language, table.summary({ projects: formatList(projects, language) })];
    }),
  );
}
