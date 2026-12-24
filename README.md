# I Hate Money for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com) that brings your shared
budgets from [I Hate Money](https://ihatemoney.org) into Gladys, and adds an expense from a scene.

> Tested against a real I Hate Money server (version 7, in Docker), not yet with Gladys: feedback
> welcome.

## What it does

- **Devices**: one per project (up to three on the same server): the balance of every participant,
  the total spent, the last expense (description, amount and payer) and its amount. Every amount is in
  the currency of the project.
- **Dashboard widget**: the participants of a project, green when they are owed money and red when
  they owe, with the total spent and the last expense.
- **Scene trigger**: a new expense in a project (filter on the project and on the payer), with its
  description, amount, payer, participants and a ready-made sentence.
- **Scene actions**: add an expense paid by a participant, for some or all of them; read the
  balances as a sentence. An expense the server did not confirm is never sent again.

It reads the REST API of I Hate Money (`/api/projects/<id>` and `/api/projects/<id>/bills`) with
the identifier and private code of each project, or the token of an invitation link, every 5 minutes
by default. It works with a server on your network or with the public instance
`https://ihatemoney.org` (local and cloud transports).

## Requirements

- Gladys Assistant 5.1.0 or later.
- An I Hate Money server reachable from Gladys, and the identifier and private code (or an
  invitation link) of each project.

## Installation

In Gladys, open **Integrations → Install from GitHub** and enter the address of this repository:

```
https://github.com/guim31/gladys-ihatemoney
```

Then type the address of the server and the projects in the configuration, click **Test the
connection**, and add the projects from the **Discover** tab. The full guide is in
[docs/en.md](docs/en.md) (also in [French](docs/fr.md), [German](docs/de.md) and
[Spanish](docs/es.md)).

## Limits

- Up to three projects, all on the same server.
- A new expense is seen at the next reading (5 minutes by default): I Hate Money pushes nothing.
- The trigger fires for new expenses only, not for reimbursements nor edited or deleted bills.
- The scene action adds an expense in the currency of the project, dated today.

## Development

```bash
npm install
npm test
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store .
```

The tests run against the fake Gladys of the SDK and an in-memory I Hate Money
(`test/helpers/world.js`) serving answers recorded from a real server; nothing touches the network.
See [CLAUDE.md](CLAUDE.md) for the architecture and the rules of the repository.

## Credits

- [I Hate Money](https://github.com/spiral-project/ihatemoney) by Alexis Métaireau and
  contributors: its API documentation, and its Docker image, used to record the test fixtures (with
  invented names).
- The cover shows the wordmark of the I Hate Money web interface ("#! money?", in the Lobster font
  shipped with the project), from the
  [I Hate Money repository](https://github.com/spiral-project/ihatemoney).
- Built from the official
  [integration template](https://github.com/GladysAssistant/integration-template-js) and the
  [Gladys integration SDK](https://github.com/GladysAssistant/integration-sdk-js).

Not affiliated with the I Hate Money project.

## License

[Apache-2.0](LICENSE)
