# Security policy

## Security maintainer

**Nasr Aldin** ([`@nasraldin`](https://github.com/nasraldin),
[ns@nasraldin.com](mailto:ns@nasraldin.com), [nasraldin.com](https://nasraldin.com))
maintains Moca Studio and handles security reports, vulnerability triage, fixes and
coordinated disclosure.

Repository: [nasraldin/diwan](https://github.com/nasraldin/diwan).

## Supported versions

Moca Studio is in early development and has no releases yet. Security fixes target the
`main` branch only; there is no commitment to maintain earlier commits or snapshots.

| Version       | Supported |
| ------------- | --------- |
| `main`        | Yes       |
| Anything else | No        |

## Reporting a vulnerability

Report vulnerabilities privately through GitHub:

1. Open the repository's [**Security** tab](https://github.com/nasraldin/diwan/security).
2. Choose **Report a vulnerability**.
3. Fill in the form and submit it.

Only you and the maintainer can see the report. Don't report security problems in
public issues, pull requests or discussions.

Include in the report:

- The affected component and commit.
- A description of the issue, its impact and the conditions needed to encounter it.
- Minimal reproduction steps using a local environment you own or are authorised
  to test, with synthetic data and no real credentials.
- Any proposed mitigation and how you would like to be credited.

Don't send API keys, access tokens, personal data or unredacted logs.

## Scope

Reports may cover Moca Studio's source code, runner, adapters, control plane and clients.
Relevant issues include agent isolation, policy enforcement, authentication,
credential handling and unintended command execution.

Test only systems you own or have explicit permission to test. This policy does
not authorise testing of provider services, other people's deployments or third-party
infrastructure.

## Handling reports

The maintainer will assess reports, coordinate any fix and discuss disclosure and
credit with the reporter, normally in a GitHub security advisory. There is no
guaranteed response or remediation deadline, and no paid bug-bounty programme.

The [security and privacy documentation](docs/14-security-and-privacy.md) describes
the threat model, implemented controls and tracked limitations. This policy does
not certify that those limitations have been resolved.
