// -----------------------------------------------------------------------------
// The Gladys device of an I Hate Money project (src/ihatemoney.js): one per
// project configured, with
//
//   - the balance of every participant (positive: the participant is owed
//     money), named after the participant, deactivated ones included (they
//     can still owe or be owed);
//   - the total spent (the expenses, reimbursements left out);
//   - the last expense (the most recently created one): its description,
//     amount and payer as a text, and its amount.
//
// Every amount is in the currency of the project. The platform ids are the
// project identifier and the participant id given by I Hate Money: renaming a
// project or a participant keeps its device and feature. A new participant
// adds a feature: Gladys then proposes "Update" in the Discover tab. Every
// feature is read-only, with should_poll: false: the readings run in the
// container (src/monitor.js).
//
// Couples checked against the Gladys front in test/gladys-rules.test.js.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { NAMES, clip } from './texts.js';

export const DEVICE_TYPE = 'project';
export const FEATURE_KEYS = ['total_spent', 'last_expense', 'last_expense_amount'];
export const balanceKey = (memberId) => `balance_${memberId}`;

// Display bounds only (the core never applies them), symmetric for the
// amounts that can be negative (balances, a bill entered as a refund).
const MAX_AMOUNT = 1e9;
const MAX_NAME = 40;

const CURRENCY_UNITS = { EUR: UNITS.EURO, USD: UNITS.DOLLAR, GBP: UNITS.POUND_STERLING };

/** The unit of an amount in this currency, or undefined. */
export const unitOf = (currency) => CURRENCY_UNITS[currency];

const platformId = (id) => String(id).replace(/[^A-Za-z0-9-]/g, '_');

/** External ids of the device of a project: `device`, and `feature(key)`. */
export function projectIds(gladys, projectId) {
  return gladys.externalIds(DEVICE_TYPE, platformId(projectId));
}

const feature = (name, externalId, category, type, extra) => ({
  name,
  external_id: externalId,
  category,
  type,
  read_only: true,
  has_feedback: false,
  ...extra,
});

/** The name of the balance feature of every member: distinct from each other and the rest. */
export function memberNames(project, language = 'fr') {
  const names = NAMES[language] ?? NAMES.fr;
  const taken = new Set(FEATURE_KEYS.map((key) => names[key].toLowerCase()));
  const result = new Map();
  for (const member of project.members) {
    let name = clip(member.name.trim() || `#${member.id}`, MAX_NAME);
    if (taken.has(name.toLowerCase())) {
      name = clip(`${member.name.trim()} (${names.participant} #${member.id})`, MAX_NAME);
    }
    if (taken.has(name.toLowerCase())) {
      name = `#${member.id}`;
    }
    taken.add(name.toLowerCase());
    result.set(member.id, name);
  }
  return result;
}

/**
 * The discovery payload of a project.
 * @param {object} gladys
 * @param {object} project `{ id, name, currency, members }` (src/ihatemoney.js)
 * @param {string} language of the feature names
 */
export function buildDevice(gladys, project, language = 'fr') {
  const ids = projectIds(gladys, project.id);
  const names = NAMES[language] ?? NAMES.fr;
  const unit = unitOf(project.currency);
  const money = (name, key, min = -MAX_AMOUNT) =>
    feature(name, ids.feature(key), CATEGORIES.CURRENCY, TYPES.CURRENCY.DECIMAL, {
      keep_history: true,
      min,
      max: MAX_AMOUNT,
      ...(unit ? { unit } : {}),
    });
  const members = memberNames(project, language);
  const features = [
    ...project.members.map((member) => money(members.get(member.id), balanceKey(member.id))),
    money(names.total_spent, 'total_spent', 0),
    feature(names.last_expense, ids.feature('last_expense'), CATEGORIES.TEXT, TYPES.TEXT.TEXT, {
      keep_history: false,
      min: 0,
      max: 0,
    }),
    money(names.last_expense_amount, 'last_expense_amount'),
  ];
  // Without a Gladys unit, the currency goes in the device name.
  const suffix = !unit && project.currency ? ` (${project.currency})` : '';
  return {
    name: `${clip(project.name || project.id, 60)}${suffix}`,
    external_id: ids.device,
    model: 'I Hate Money project',
    should_poll: false,
    params: [],
    features,
  };
}
