# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- One device per I Hate Money project (up to three on the same server): the
  balance of every participant, the total spent, the last expense and its
  amount, in the currency of the project.
- Authentication by the private code of a project, or by its invitation link.
- Scene trigger "new expense", with filters on the project and the payer.
- Scene actions "add an expense" (paid by a participant, for some or all of
  them, never sent twice when unconfirmed) and "read the balances".
- Dashboard widget with the balances of a project, the total spent and the
  last expense.
- Documentation in English, French, German and Spanish.
