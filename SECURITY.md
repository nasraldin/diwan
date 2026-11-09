# Security policy

## Security maintainer

**Nasr Aldin ([`@nasraldin`](https://github.com/nasraldin))** maintains Diwan and
handles security reports, vulnerability triage, fixes and coordinated disclosure.

Repository: [nasraldin/diwan](https://github.com/nasraldin/diwan).

## Project status and supported versions

Diwan is under active development. Security fixes target the current `main`
branch; there is no commitment to maintain earlier development snapshots.

The repository is currently private, and its root package declares `UNLICENSED`.
This policy does not grant an open-source licence or claim external adoption.

## Reporting a vulnerability

Send sensitive details to Nasr Aldin through a private contact channel you have
already agreed with him. If you do not have one, request a private reporting
channel in a repository issue you can access. Include only the contact request,
without vulnerability details, logs or credentials.

Include the following in the private report:

- The affected component and commit or version.
- A description of the issue, its impact and the conditions needed to encounter it.
- Minimal reproduction steps using a local environment you own or are authorised
  to test, with synthetic data and no real credentials.
- Any proposed mitigation and how you would like to be credited.

Do not put sensitive vulnerability details in issues or pull requests. Do not
send API keys, access tokens, personal data or unredacted logs.

## Scope

Reports may cover Diwan's source code, runner, adapters, control plane and clients.
Relevant issues include agent isolation, policy enforcement, authentication,
credential handling and unintended command execution.

Test only systems you own or have explicit permission to test. This policy does
not authorise testing of provider services, other people's deployments or third-party
infrastructure.

## Handling reports

The maintainer will assess reports, coordinate any fix and discuss disclosure and
credit with the reporter. There is no guaranteed response or remediation deadline,
and no paid bug-bounty programme is offered by this policy.

The [security and privacy documentation](docs/14-security-and-privacy.md) describes
the threat model, implemented controls and tracked limitations. This policy does
not certify that those limitations have been resolved.
