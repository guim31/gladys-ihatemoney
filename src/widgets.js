// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `overview`.
//
// One project (the one chosen in the widget settings, or the first one added
// in Gladys): a `card-list` of the participants, the largest balances first
// (8 rows at most, the core's cap), the amount as a badge, green when the
// participant is owed money, red when they owe; above it, a `status` list
// with the total spent and the last expense. The footer gives the time of the
// reading. The total and the last expense can be hidden in the settings.
// Budget: 1 status, 1 card-list, 2 texts at most.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { WIDGET_KEY } from './monitor.js';
import { clip, formatAmount, formatDate } from './texts.js';

export const MAX_ROWS = 8;
export const TTL_SECONDS = 300;
export const SETTINGS = ['device', 'show_total', 'show_last_expense'];

export const TEXT = {
  waiting: {
    en: 'Waiting for I Hate Money…',
    fr: 'En attente d’I Hate Money…',
    de: 'Warte auf I Hate Money…',
    es: 'Esperando a I Hate Money…',
  },
  noProject: {
    en: 'Add a project to Gladys',
    fr: 'Ajoutez un projet à Gladys',
    de: 'Füge ein Projekt hinzu',
    es: 'Añada un proyecto a Gladys',
  },
  unavailable: {
    en: 'I Hate Money does not answer',
    fr: 'I Hate Money ne répond pas',
    de: 'I Hate Money antwortet nicht',
    es: 'I Hate Money no responde',
  },
  totalSpent: { en: 'Total spent', fr: 'Total dépensé', de: 'Gesamtausgaben', es: 'Total gastado' },
  lastExpense: {
    en: 'Last expense',
    fr: 'Dernière dépense',
    de: 'Letzte Ausgabe',
    es: 'Último gasto',
  },
  isOwed: { en: 'is owed', fr: 'à recevoir', de: 'bekommt', es: 'le deben' },
  owes: { en: 'owes', fr: 'doit', de: 'schuldet', es: 'debe' },
  settled: { en: 'settled up', fr: 'à jour', de: 'beglichen', es: 'saldado' },
  inactive: { en: 'deactivated', fr: 'désactivé', de: 'deaktiviert', es: 'desactivado' },
  readAt: { en: 'Read', fr: 'Lu le', de: 'Gelesen', es: 'Leído' },
};

const t = (text, language) => text[language] ?? text.en;

/** A setting of the widget: shown unless set to false. */
const shown = (settings, key) => settings?.[key] !== false && settings?.[key] !== 'false';

/** The colour of a balance: green when owed, red when owing. */
export function balanceColor(balance) {
  if (balance >= 0.01) {
    return WIDGET_COLORS.SUCCESS;
  }
  return balance <= -0.01 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL;
}

/** One row of the list: a participant. */
export function memberItem(member, currency, language) {
  const settled = Math.abs(member.balance) < 0.01;
  const who = settled
    ? t(TEXT.settled, language)
    : t(member.balance > 0 ? TEXT.isOwed : TEXT.owes, language);
  const subtitle = member.activated ? who : `${who} · ${t(TEXT.inactive, language)}`;
  const row = { title: clip(member.name, 60), subtitle: clip(subtitle, 60) };
  if (!settled) {
    row.badge = {
      text: clip(formatAmount(Math.abs(member.balance), currency, language), 16),
      color: balanceColor(member.balance),
    };
  }
  return row;
}

const heading = (text) => ({
  ttl_seconds: 60,
  components: [{ type: 'text', variant: 'heading', text }],
});

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(monitor, { language = 'en', settings = {} } = {}) {
      const lang = TEXT.owes[language] ? language : 'en';
      const created = monitor.created();
      const entry = settings.device
        ? created.find((item) => item.ids.device === settings.device)
        : created[0];
      if (!entry) {
        if (monitor.entries().length === 0) {
          return heading(
            monitor.problemMessage() ? t(TEXT.unavailable, lang) : t(TEXT.waiting, lang),
          );
        }
        return heading(t(TEXT.noProject, lang));
      }
      const { project, summary } = entry;
      const currency = project.currency;
      const status = [];
      if (shown(settings, 'show_total')) {
        status.push({
          label: t(TEXT.totalSpent, lang),
          value: clip(formatAmount(summary.totalSpent, currency, lang), 40),
          icon: 'shopping-bag',
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      const last = monitor.lastExpenseText(entry, lang);
      if (last && shown(settings, 'show_last_expense')) {
        status.push({
          label: t(TEXT.lastExpense, lang),
          value: clip(last, 40),
          icon: 'shopping-cart',
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      const components = [{ type: 'text', variant: 'heading', text: clip(entry.name, 40) }];
      if (status.length > 0) {
        components.push({ type: 'status', items: status });
      }
      const rows = project.members
        .filter((member) => member.activated || Math.abs(member.balance) >= 0.01)
        .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
        .slice(0, MAX_ROWS);
      if (rows.length > 0) {
        components.push({
          type: 'card-list',
          display: 'list',
          items: rows.map((member) => memberItem(member, currency, lang)),
        });
      }
      const unavailable = entry.problem ? ` · ${t(TEXT.unavailable, lang)}` : '';
      components.push({
        type: 'text',
        variant: 'caption',
        text: clip(
          `I Hate Money · ${t(TEXT.readAt, lang)} ${formatDate(entry.lastSuccessAt, lang)}${unavailable}`,
          80,
        ),
      });
      return { ttl_seconds: TTL_SECONDS, components };
    },
  },
};
