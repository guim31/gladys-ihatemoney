// -----------------------------------------------------------------------------
// Texts produced by the container, in the four languages of Gladys (the
// language of the configuration for the feature names and the scene texts, the
// language of the dashboard for the widget), the number formats, and the error
// a failed action throws (shown in red by Gladys).
// -----------------------------------------------------------------------------

export const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };
export const LANGS = Object.keys(LOCALES);

/**
 * A failed action: Gladys shows the message in red, in the language of the
 * user. Thrown with the multi-language object as message.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

// Names of the features of a project, frozen at creation in Gladys. The
// balance of a participant is named after the participant.
export const NAMES = {
  en: {
    total_spent: 'Total spent',
    last_expense: 'Last expense',
    last_expense_amount: 'Amount of the last expense',
    participant: 'participant',
  },
  fr: {
    total_spent: 'Total dépensé',
    last_expense: 'Dernière dépense',
    last_expense_amount: 'Montant de la dernière dépense',
    participant: 'participant',
  },
  de: {
    total_spent: 'Gesamtausgaben',
    last_expense: 'Letzte Ausgabe',
    last_expense_amount: 'Betrag der letzten Ausgabe',
    participant: 'Teilnehmer',
  },
  es: {
    total_spent: 'Total gastado',
    last_expense: 'Último gasto',
    last_expense_amount: 'Importe del último gasto',
    participant: 'participante',
  },
};

// Sentences of the scene actions and of the scene trigger. Functions take `p`.
export const PHRASES = {
  en: {
    newExpense: (p) => `${p.payer} paid "${p.what}" in ${p.project}: ${p.amount}, for ${p.owers}.`,
    added: (p) => `Expense "${p.what}" of ${p.amount} paid by ${p.payer} added to ${p.project}.`,
    owed: (p) => `${p.name} is owed ${p.amount}`,
    owes: (p) => `${p.name} owes ${p.amount}`,
    settled: (p) => `${p.project}: all settled up.`,
    balances: (p) => `${p.project}: ${p.list}.`,
    everyone: 'everyone',
  },
  fr: {
    newExpense: (p) =>
      `${p.payer} a payé « ${p.what} » dans ${p.project} : ${p.amount}, pour ${p.owers}.`,
    added: (p) =>
      `Dépense « ${p.what} » de ${p.amount} payée par ${p.payer} ajoutée dans ${p.project}.`,
    owed: (p) => `on doit ${p.amount} à ${p.name}`,
    owes: (p) => `${p.name} doit ${p.amount}`,
    settled: (p) => `${p.project} : tout est réglé.`,
    balances: (p) => `${p.project} : ${p.list}.`,
    everyone: 'tout le monde',
  },
  de: {
    newExpense: (p) =>
      `${p.payer} hat „${p.what}“ in ${p.project} bezahlt: ${p.amount}, für ${p.owers}.`,
    added: (p) =>
      `Ausgabe „${p.what}“ über ${p.amount}, bezahlt von ${p.payer}, in ${p.project} hinzugefügt.`,
    owed: (p) => `${p.name} bekommt ${p.amount}`,
    owes: (p) => `${p.name} schuldet ${p.amount}`,
    settled: (p) => `${p.project}: alles beglichen.`,
    balances: (p) => `${p.project}: ${p.list}.`,
    everyone: 'alle',
  },
  es: {
    newExpense: (p) => `${p.payer} pagó «${p.what}» en ${p.project}: ${p.amount}, para ${p.owers}.`,
    added: (p) => `Gasto «${p.what}» de ${p.amount} pagado por ${p.payer} añadido en ${p.project}.`,
    owed: (p) => `a ${p.name} le deben ${p.amount}`,
    owes: (p) => `${p.name} debe ${p.amount}`,
    settled: (p) => `${p.project}: todo saldado.`,
    balances: (p) => `${p.project}: ${p.list}.`,
    everyone: 'todos',
  },
};

// Connection status and configuration action messages, keyed by message.
export const STATUS = {
  en: {
    initFailed: 'The integration could not start: see its logs.',
    noServer: 'Enter the address of your I Hate Money server.',
    invalidUrl:
      'The address of the server is not understood: for example http://192.168.1.20:8000.',
    noProject: 'Enter the identifier and the private code of a project.',
    incomplete: (p) => `Project ${p.slot}: the identifier or the private code is missing.`,
    unauthorized: (p) =>
      `I Hate Money refuses the identifier or the private code of the project ${p.project}.`,
    badAnswer: 'The address does not answer like an I Hate Money server: check it.',
    unavailable: (p) => `I Hate Money does not answer for ${p.project}: the last values are kept.`,
    summary: (p) => `Connected to I Hate Money: ${p.projects}.`,
    project: (p) => `${p.name} (${p.members} participant(s), ${p.bills} bill(s))`,
  },
  fr: {
    initFailed: "L'intégration n'a pas pu démarrer : voir ses journaux.",
    noServer: "Indiquez l'adresse de votre serveur I Hate Money.",
    invalidUrl: "L'adresse du serveur n'est pas comprise : par exemple http://192.168.1.20:8000.",
    noProject: "Indiquez l'identifiant et le code privé d'un projet.",
    incomplete: (p) => `Projet ${p.slot} : l'identifiant ou le code privé manque.`,
    unauthorized: (p) =>
      `I Hate Money refuse l'identifiant ou le code privé du projet ${p.project}.`,
    badAnswer: "L'adresse ne répond pas comme un serveur I Hate Money : vérifiez-la.",
    unavailable: (p) =>
      `I Hate Money ne répond pas pour ${p.project} : les dernières valeurs sont gardées.`,
    summary: (p) => `Connecté à I Hate Money : ${p.projects}.`,
    project: (p) => `${p.name} (${p.members} participant(s), ${p.bills} dépense(s))`,
  },
  de: {
    initFailed: 'Die Integration konnte nicht starten: siehe ihre Protokolle.',
    noServer: 'Gib die Adresse deines I-Hate-Money-Servers an.',
    invalidUrl:
      'Die Adresse des Servers wird nicht verstanden: zum Beispiel http://192.168.1.20:8000.',
    noProject: 'Gib die Kennung und den privaten Code eines Projekts an.',
    incomplete: (p) => `Projekt ${p.slot}: die Kennung oder der private Code fehlt.`,
    unauthorized: (p) =>
      `I Hate Money lehnt die Kennung oder den privaten Code des Projekts ${p.project} ab.`,
    badAnswer: 'Die Adresse antwortet nicht wie ein I-Hate-Money-Server: prüfe sie.',
    unavailable: (p) =>
      `I Hate Money antwortet nicht für ${p.project}: die letzten Werte bleiben erhalten.`,
    summary: (p) => `Mit I Hate Money verbunden: ${p.projects}.`,
    project: (p) => `${p.name} (${p.members} Teilnehmer, ${p.bills} Ausgabe(n))`,
  },
  es: {
    initFailed: 'La integración no pudo iniciarse: consulte sus registros.',
    noServer: 'Indique la dirección de su servidor I Hate Money.',
    invalidUrl: 'La dirección del servidor no se entiende: por ejemplo http://192.168.1.20:8000.',
    noProject: 'Indique el identificador y el código privado de un proyecto.',
    incomplete: (p) => `Proyecto ${p.slot}: falta el identificador o el código privado.`,
    unauthorized: (p) =>
      `I Hate Money rechaza el identificador o el código privado del proyecto ${p.project}.`,
    badAnswer: 'La dirección no responde como un servidor I Hate Money: compruébela.',
    unavailable: (p) =>
      `I Hate Money no responde para ${p.project}: se conservan los últimos valores.`,
    summary: (p) => `Conectado a I Hate Money: ${p.projects}.`,
    project: (p) => `${p.name} (${p.members} participante(s), ${p.bills} gasto(s))`,
  },
};

// Why the scene actions failed. Functions take `p`.
export const FAILURES = {
  en: {
    notProject: 'Choose an I Hate Money project added to Gladys.',
    noDescription: 'The description of the expense is empty.',
    badAmount: 'The amount is not understood: a positive amount such as 12.50.',
    unknownPayer: (p) => `No participant named "${p.name}" in ${p.project}.`,
    unknownParticipant: (p) => `No participant named "${p.name}" in ${p.project}.`,
    inactive: (p) => `${p.name} is deactivated in ${p.project}: reactivate them first.`,
    duplicate: 'The same expense was just sent: it is not sent twice.',
    refused:
      'I Hate Money refused the expense: check the payer and the participants in the project.',
    uncertain:
      'I Hate Money did not confirm the expense: check the project before trying again. It is not sent again.',
  },
  fr: {
    notProject: 'Choisissez un projet I Hate Money ajouté à Gladys.',
    noDescription: 'La description de la dépense est vide.',
    badAmount: "Le montant n'est pas compris : un montant positif comme 12,50.",
    unknownPayer: (p) => `Aucun participant nommé « ${p.name} » dans ${p.project}.`,
    unknownParticipant: (p) => `Aucun participant nommé « ${p.name} » dans ${p.project}.`,
    inactive: (p) => `${p.name} est désactivé dans ${p.project} : réactivez-le d'abord.`,
    duplicate: 'La même dépense vient d’être envoyée : elle ne part pas deux fois.',
    refused:
      'I Hate Money a refusé la dépense : vérifiez le payeur et les participants dans le projet.',
    uncertain:
      "I Hate Money n'a pas confirmé la dépense : vérifiez le projet avant de recommencer. Elle n'est pas renvoyée.",
  },
  de: {
    notProject: 'Wähle ein zu Gladys hinzugefügtes I-Hate-Money-Projekt.',
    noDescription: 'Die Beschreibung der Ausgabe ist leer.',
    badAmount: 'Der Betrag wird nicht verstanden: ein positiver Betrag wie 12,50.',
    unknownPayer: (p) => `Kein Teilnehmer namens „${p.name}“ in ${p.project}.`,
    unknownParticipant: (p) => `Kein Teilnehmer namens „${p.name}“ in ${p.project}.`,
    inactive: (p) => `${p.name} ist in ${p.project} deaktiviert: aktiviere die Person zuerst.`,
    duplicate: 'Dieselbe Ausgabe wurde gerade gesendet: sie wird nicht zweimal gesendet.',
    refused:
      'I Hate Money hat die Ausgabe abgelehnt: prüfe den Zahler und die Teilnehmer im Projekt.',
    uncertain:
      'I Hate Money hat die Ausgabe nicht bestätigt: prüfe das Projekt, bevor du es erneut versuchst; sie wird nicht erneut gesendet.',
  },
  es: {
    notProject: 'Elija un proyecto de I Hate Money añadido a Gladys.',
    noDescription: 'La descripción del gasto está vacía.',
    badAmount: 'El importe no se entiende: un importe positivo como 12,50.',
    unknownPayer: (p) => `Ningún participante llamado «${p.name}» en ${p.project}.`,
    unknownParticipant: (p) => `Ningún participante llamado «${p.name}» en ${p.project}.`,
    inactive: (p) => `${p.name} está desactivado en ${p.project}: reactívelo primero.`,
    duplicate: 'El mismo gasto se acaba de enviar: no se envía dos veces.',
    refused:
      'I Hate Money rechazó el gasto: compruebe el pagador y los participantes en el proyecto.',
    uncertain:
      'I Hate Money no confirmó el gasto: compruebe el proyecto antes de volver a intentarlo. No se vuelve a enviar.',
  },
};

/** A STATUS, PHRASES or FAILURES entry as a multi-language object. */
export function render(table, key, params = {}) {
  return Object.fromEntries(
    LANGS.map((language) => {
      const entry = table[language][key];
      return [language, typeof entry === 'function' ? entry(params) : entry];
    }),
  );
}

/** Throws the failure `key` of FAILURES (or STATUS) in the four languages. */
export function fail(key, params, table = FAILURES) {
  throw new ActionFailure(render(table, key, params));
}

const locale = (language) => LOCALES[language] ?? LOCALES.en;
const ISO_CURRENCY = /^[A-Z]{3}$/;

/** An amount with its currency: "1 234,56 €", "-12.30 CHF", "12,30" without currency. */
export function formatAmount(value, currency, language) {
  if (value === null || value === undefined) {
    return '–';
  }
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (currency && ISO_CURRENCY.test(currency)) {
    try {
      return new Intl.NumberFormat(locale(language), {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        ...digits,
      }).format(value);
    } catch {
      // An unknown code falls back on the plain number.
    }
  }
  const number = new Intl.NumberFormat(locale(language), digits).format(value);
  return currency ? `${number} ${currency}` : number;
}

/** Date and time in the time zone of Gladys (TZ): "15/10 17:38". */
export function formatDate(ms, language) {
  return new Intl.DateTimeFormat(locale(language), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

/** A list of names: "Camille, Léo and Alex". */
export function formatList(names, language) {
  return new Intl.ListFormat(locale(language), { style: 'long', type: 'conjunction' }).format(
    names,
  );
}

export const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
