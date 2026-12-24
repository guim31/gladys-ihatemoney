// -----------------------------------------------------------------------------
// Client of the REST API of I Hate Money (https://ihatemoney.readthedocs.io/en/latest/api.html),
// for one project: the project (name, currency, participants and their
// balances), its bills, and a new bill.
//
// Authentication: HTTP basic with the project id and its private code, or the
// token of an invitation link as a bearer. A wrong project id and a wrong code
// both answer 401: the server does not tell which.
//
// Answers checked against a real server (ihatemoney/ihatemoney image, version
// 7): the balances are floats (754.2358333333333), the bill ids grow across
// the whole server, `creation_date` is a day without time, and a 400 carries
// the errors of the form by field.
// -----------------------------------------------------------------------------

import { httpRequest } from './http.js';

// The currency of a project "without currency".
export const NO_CURRENCY = 'XXX';
export const BILL_TYPES = { EXPENSE: 'Expense', REIMBURSEMENT: 'Reimbursement' };

export class IhmError extends Error {
  /**
   * @param {string} message never holds a secret, a name or an amount
   * @param {object} details
   * @param {string} details.kind unauthorized | invalid | notFound | server | network | badAnswer
   * @param {number} [details.status] HTTP status
   * @param {boolean} [details.maybeSent] whether a write may have reached the server
   * @param {string[]} [details.fields] fields refused by the form (HTTP 400)
   */
  constructor(message, { kind, status, code, maybeSent = true, fields = [] }) {
    super(message);
    this.name = 'IhmError';
    this.kind = kind;
    // The network error code (ECONNREFUSED, ETIMEDOUT…), when there is one.
    this.code = code;
    this.status = status;
    this.maybeSent = maybeSent;
    this.fields = fields;
  }
}

const READ_TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 20000;

export const round2 = (value) => Math.round(Number(value) * 100) / 100;

export class IhmClient {
  /**
   * @param {object} options
   * @param {string} options.serverUrl base URL, without `/api`
   * @param {{ id: string, code?: string, token?: string }} options.project
   * @param {Function} [options.request] httpRequest, replaced in the tests
   */
  constructor({ serverUrl, project, request = httpRequest }) {
    this.base = `${serverUrl}/api/projects/${encodeURIComponent(project.id)}`;
    this.request = request;
    this.authorization = project.token
      ? `Bearer ${project.token}`
      : `Basic ${Buffer.from(`${project.id}:${project.code ?? ''}`, 'utf8').toString('base64')}`;
  }

  async call(path, { method = 'GET', body } = {}) {
    const headers = { authorization: this.authorization };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    let response;
    try {
      response = await this.request(`${this.base}${path}`, {
        method,
        headers,
        // Readings give up sooner: three projects must fit in an action of 60 s.
        timeoutMs: method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      throw new IhmError(`I Hate Money unreachable: ${err.message}`, {
        // A redirect: the address is not the one of the server (http instead of https?).
        kind: err.code === 'EREDIRECT' ? 'badAnswer' : 'network',
        code: err.code,
        maybeSent: err.maybeSent !== false,
      });
    }
    const { status } = response;
    let json;
    try {
      json = JSON.parse(response.body);
    } catch {
      json = undefined;
    }
    if (status === 401 || status === 403) {
      throw new IhmError(`I Hate Money refused the credentials (HTTP ${status})`, {
        kind: 'unauthorized',
        status,
        maybeSent: false,
      });
    }
    if (status === 400) {
      const fields =
        json && typeof json === 'object' && !Array.isArray(json) ? Object.keys(json) : [];
      throw new IhmError(`I Hate Money refused the request (HTTP 400: ${fields.join(', ')})`, {
        kind: 'invalid',
        status,
        maybeSent: false,
        fields,
      });
    }
    if (status === 404) {
      throw new IhmError('I Hate Money answered HTTP 404', {
        kind: 'notFound',
        status,
        maybeSent: false,
      });
    }
    if (status < 200 || status >= 300) {
      throw new IhmError(`I Hate Money answered HTTP ${status}`, { kind: 'server', status });
    }
    if (json === undefined) {
      throw new IhmError('I Hate Money sent an answer that is not JSON', {
        kind: 'badAnswer',
        status,
      });
    }
    return json;
  }

  /** The project: `{ id, name, currency, members }`. */
  async project() {
    const json = await this.call('');
    if (!json || typeof json !== 'object' || !Array.isArray(json.members)) {
      throw new IhmError('I Hate Money sent a project without participants', {
        kind: 'badAnswer',
      });
    }
    return normalizeProject(json);
  }

  /** Every bill of the project, as the API lists them. */
  async bills() {
    const json = await this.call('/bills');
    if (!Array.isArray(json)) {
      throw new IhmError('I Hate Money sent bills that are not a list', { kind: 'badAnswer' });
    }
    return json.map(normalizeBill).filter((bill) => bill !== null);
  }

  /**
   * A new expense. Returns the id of the bill.
   * @param {object} bill
   * @param {string} bill.what
   * @param {number} bill.payer member id
   * @param {number[]} bill.payedFor member ids
   * @param {number} bill.amount in the currency of the project
   * @param {string} bill.date YYYY-MM-DD
   */
  async addBill({ what, payer, payedFor, amount, date }) {
    const json = await this.call('/bills', {
      method: 'POST',
      body: {
        what,
        payer,
        payed_for: payedFor,
        amount,
        date,
        bill_type: BILL_TYPES.EXPENSE,
      },
    });
    const id = Number(json);
    if (!Number.isInteger(id)) {
      throw new IhmError('I Hate Money did not give the id of the new bill', {
        kind: 'badAnswer',
      });
    }
    return id;
  }
}

/** What the integration keeps of a project: never the contact email. */
export function normalizeProject(json) {
  const currency = typeof json.default_currency === 'string' ? json.default_currency : '';
  return {
    id: String(json.id ?? ''),
    name: String(json.name ?? json.id ?? ''),
    currency: /^[A-Z]{3}$/.test(currency) && currency !== NO_CURRENCY ? currency : null,
    members: json.members
      .filter((member) => member && Number.isInteger(member.id))
      .map((member) => ({
        id: member.id,
        name: String(member.name ?? `#${member.id}`),
        activated: member.activated !== false,
        balance: round2(Number(member.balance) || 0),
      })),
  };
}

/** A bill with the fields used here, or null when it is not one. */
export function normalizeBill(json) {
  if (!json || !Number.isInteger(json.id)) {
    return null;
  }
  const currency = typeof json.original_currency === 'string' ? json.original_currency : '';
  return {
    id: json.id,
    type:
      json.bill_type === BILL_TYPES.REIMBURSEMENT ? BILL_TYPES.REIMBURSEMENT : BILL_TYPES.EXPENSE,
    what: String(json.what ?? ''),
    payerId: json.payer_id,
    owerIds: Array.isArray(json.owers) ? json.owers.map((ower) => ower?.id) : [],
    amount: round2(Number(json.amount) || 0),
    converted: round2(Number(json.converted_amount ?? json.amount) || 0),
    currency: /^[A-Z]{3}$/.test(currency) && currency !== NO_CURRENCY ? currency : null,
    date: typeof json.date === 'string' ? json.date : null,
  };
}
