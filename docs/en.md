# I Hate Money

Your shared budgets from [I Hate Money](https://ihatemoney.org) in Gladys Assistant: who owes what in
each project, the total spent, the last expense, a scene trigger on every new expense, and scene
actions that add an expense or read the balances aloud.

Tested against a real I Hate Money server, not yet with Gladys: feedback welcome.

Not affiliated with the I Hate Money project.

## What you get

- One **device per project** (up to three): the balance of every participant (positive: the
  participant is owed money, negative: they owe), the total spent, the last expense (description,
  amount, payer) and its amount alone.
- A **dashboard widget**: the participants of a project, green when they are owed money and red when
  they owe, with the total spent and the last expense.
- A **scene trigger**: a new expense in a project, with a filter on who paid it.
- Two **scene actions**: add an expense (paid by a participant, for some or all of them), read the
  balances as a sentence to send or read aloud.

## Requirements

- Gladys Assistant 5.1.0 or later.
- An I Hate Money server reachable from Gladys: your own server (Docker image
  `ihatemoney/ihatemoney`, tested with version 7), or the public instance `https://ihatemoney.org`.
- For each project: its identifier and its private code, or an invitation link.

## Configuration

### Finding the identifier and the code

- The **identifier** of a project is in its address: in `https://ihatemoney.org/flatmates/`, it is
  `flatmates`. It is also the name you type to log in to the project.
- The **private code** is the password of the project, chosen when it was created ("Private code").
- Without the code, an **invitation link** works too: in the project, **Invite people → Share an
  invitation link**, copy the link (it looks like `https://.../flatmates/join/WyJ...`) and paste it
  in place of the code. The identifier can then stay empty. The link stops working when the private
  code of the project changes.

The code and the link give full access to the project: keep them as safe as a password.

### Settings

- **Server address**: the address of the web interface, port included, for example
  `http://192.168.1.20:8000` or `https://ihatemoney.org`. Without `/api`.
- **Project 1, 2 and 3**: the identifier and the private code (or invitation link) of each project.
  Projects 2 and 3 are optional; all of them are on the same server.
- **Reading interval**: 2, 5 (default), 15 or 30 minutes. Each reading costs two requests per
  project.
- **Language of the names and sentences**: names of the features (fixed when a device is added) and
  sentences sent to the scenes.

Save, click **Test the connection**, then add the projects from the **Discover** tab.

## Devices

| Feature                    | Meaning                                                      |
| -------------------------- | ------------------------------------------------------------ |
| _Name of a participant_    | Their balance: positive when owed money, negative when owing |
| Total spent                | Sum of the expenses of the project (reimbursements left out) |
| Last expense               | Description, amount and payer of the last expense created    |
| Amount of the last expense | Its amount, in the currency of the project                   |

Every amount is in the currency of the project. Euros, dollars and pounds have their Gladys unit; for
another currency (or a project without currency) the currency code is added to the name of the device.
The balances are those computed by I Hate Money, rounded to the cent. A deactivated participant keeps
their feature: they can still owe or be owed money.

A participant added to the project later adds a feature: Gladys then proposes **Update** on the device
in the **Discover** tab.

## Dashboard widget

Add the **I Hate Money balances** widget to a dashboard, and choose the project in its settings
(empty: the first configured project that is added to Gladys). It shows the participants, the largest balances first (eight at
most), the total spent and the last expense, and the time of the last reading. The total and the last
expense can be hidden in the settings of the widget.

## Scene triggers

**I Hate Money: new expense** fires when an expense is added to a project, at the next reading (5
minutes by default). Filters: the project, and the name of the payer (as written in I Hate Money).
Information passed on to the scene: description, amount, currency, paid by, for whom, project, and a
ready-made sentence ("Léo paid "Pizza" in Flatmates: €36.90, for everyone.").

Reimbursements do not fire it, nor the expenses added by the scene action of this integration (a
scene adding an expense on a new expense would loop). When a reading finds more than five new expenses
at once (an import, a long stop), only the five most recent ones fire the trigger.

## Scene actions

- **I Hate Money: add an expense**: the project, a description, an amount (`12.50` or `12,50`), the
  payer (name of a participant) and, optionally, the participants it is for, separated by commas
  (empty: every active participant). The expense is shared by I Hate Money according to the weights of
  the participants, dated today, in the currency of the project. Names are matched without regard to
  case, and without accents when no other participant matches. The result: a sentence, the id of the
  bill and the amount.
- **I Hate Money: read the balances**: who owes what in one project, or in every project added (field
  left empty), as one sentence.

Adding an expense is always allowed: it is what anyone with the code of the project does. The same
expense sent twice within two minutes (a scene run twice) is refused. When the server does not
confirm an expense (timeout, server error), it is never sent again: check the project before trying
again.

## Scene examples

- When an expense is added to "Flatmates", send its sentence on Telegram.
- Every Sunday evening, read the balances and send them to the household.
- From a button, add "Bread" for 4.20 paid by you, for everyone.

## Privacy and data

The integration talks only to the server whose address you give, with the private code or the token of
the invitation link. Gladys stores them in its configuration; the integration never writes them to its
logs or to disk. No redirect is followed, so the credentials never leave for another address.

Under `/data` it keeps the highest bill id seen in each project (so a restart fires nothing twice) and
the ids of the expenses added by its scene action in the last week. The logs hold bill ids, project
slots ("project 1") and kinds of errors, never an identifier, a name, an amount or a description. The
contact email of the project is never kept.

## Troubleshooting

- **"refuses the identifier or the private code"**: check both; I Hate Money does not say which one is
  wrong. An invitation link stops working when the private code changes.
- **"does not answer like an I Hate Money server"**: the address is wrong, has a path too many, or
  redirects (for example `http://` to `https://`): type the final address.
- **"does not answer"**: the server is down or unreachable from Gladys; the last values are kept.
- **A participant is missing**: they joined after the device was added: use **Update** in the
  **Discover** tab.
- **"is deactivated"**: I Hate Money refuses an expense paid by or for a deactivated participant.

## Limits

- Up to three projects, all on the same server.
- A new expense is seen at the next reading, not at once (no push from I Hate Money).
- The trigger fires for new expenses only: an expense edited or deleted fires nothing (the balances
  follow at the next reading).
- The scene action adds an expense in the currency of the project, dated today; other currencies,
  dates and reimbursements are entered in I Hate Money.
- Tested against a real I Hate Money server (version 7, in Docker), not yet with Gladys: feedback
  welcome on the forum.
