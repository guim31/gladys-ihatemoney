# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration talks to one server only, the I Hate Money server whose address
you give (on your network, or `https://ihatemoney.org`), with the private code
of each project or the token of its invitation link. Gladys stores them in its
configuration; the integration never writes them to the logs or to disk, and
follows no redirect, so they are never sent to another address. It writes to a
project only through the "add an expense" scene action.

Under `/data` (its only writable volume) it keeps the highest bill id seen in
each project and the ids of the expenses its scene action added in the last
week. The logs hold bill ids and kinds of errors, never project identifiers,
names, amounts or descriptions.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and I Hate Money itself.
