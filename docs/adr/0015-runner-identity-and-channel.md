# ADR-0015 · Runner identity and the runner channel

**Status:** Accepted · 2026-11-08 (DIW-108). Builds on [ADR-0014](0014-owner-account-and-device-sessions.md); does not change it.

## Context
A runner is a daemon on a machine the owner controls. It executes agents, holds code and provider keys, and keeps a connection to the control plane open for weeks without a person at it. ADR-0014 defines how the **owner** signs in on **devices**: passwords, passkeys, sessions that idle-lock after minutes. None of that fits an unattended daemon, and docs did not say how a runner proves who it is. docs/14 §3a already fixes one piece: machine enrollment tokens are single use and expire in 15 minutes.

The credential must not be usable by someone who reads the server's database or its backups, must not travel over the wire where a recording could be replayed, must survive weeks of reconnects, and must be revocable from Settings like a device.

## Decision
1. **Enrollment.** A signed-in owner creates a one-time enrollment token (`createRunnerEnrollment`, a step-up operation like revoking a device: an enrolled machine runs agents). The server stores only its SHA-256; it expires after 15 minutes and works once.
2. **Identity is an Ed25519 key pair made on the machine.** `enrollRunner` uses up the token and registers the runner's **public** key. The private key stays in the machine's OS keychain (macOS Keychain through `security`, the Secret Service through `secret-tool` on Linux), written through stdin so it never appears in a process's arguments. A headless server without a keychain may choose a file store explicitly (`--key-store file`: 0600 file in a 0700 folder). The server never holds a secret that could act as the runner.
3. **Challenge per socket.** The runner opens `GET /v1/runners/connect` (WebSocket). The server's first message is a fresh 32-byte nonce for that socket; the runner signs `diwan-runner-connect:v2\n<runnerId>\n<nonce>` and answers `auth`; the server verifies it against the enrolled key and only then says `welcome`. No timestamp is signed, so no clock has to be trusted; nonces are never stored, so a captured answer is useless on any other socket. Unknown, revoked, wrong or late (5 s) all close with 4401 alike.
4. **No anonymous state.** Nothing is written before a signature checks. Sockets waiting for their `auth` are capped per remote address (8) and per server (64); to make room the oldest socket of the busiest address is dropped. A flood from one address mostly evicts itself; only a flood from the runner's own address, faster than the runner's round trip, can delay it.
5. **Transport.** https anywhere; plain http only to loopback (the embedded control plane), or to an address or MagicDNS name that the running local tailscaled lists as this node or a peer (`tailscale status --json`: `Self` / `Peer[].TailscaleIPs`, `DNSName`). An address in 100.64.0.0/10 or a `*.ts.net` spelling alone proves nothing, because ISPs and other VPNs use that range too. A MagicDNS name is replaced by the peer's verified address, so the runner connects exactly where tailscaled said, with no second DNS lookup (the server must then accept its Tailscale IP as `Host`, `DIWAN_ALLOWED_HOSTS`). Anything else needs https. Checked at enrollment, before the token is sent or anything written, and again at every start. A signed challenge can be relayed, and an enrollment token read, by whoever sits in the middle of an unencrypted path.
6. **Revocation.** `revokeRunner` (step-up) marks the runner revoked, disables its implicit `localCli` accounts and closes its open channel with 4401.
7. **One channel for everything.** Hello (capabilities and tool scan), heartbeats, run commands from the server, and run events with acks all travel on this socket. Workflows and the desktop start runs through the server's `RunnerHub`; runners are not Temporal workers.

## Consequences
- A database dump, a backup or a recorded connection gives nothing that can act as a runner.
- Rotation is enrollment again; revoking is instant.
- **Open item (DIW-402).** The runner and its agents run as the same OS user, so an agent process can call `security find-generic-password` or `secret-tool` itself and read the runner's key; the default keychain ACL trusts `/usr/bin/security`, the very tool the runner uses, and `-T ""` would prompt on every read and stop an unattended daemon. Without a native helper there is no ACL that tells the runner from its agents. Agents already get an allow-listed environment only, never the runner's own; full isolation (a separate OS user or a sandbox profile that denies keychain access to agents) belongs to runner-side enforcement in DIW-402. Recorded in docs/14 §2.
- If workflows later need runners as Temporal workers, only the command transport changes: the run lifecycle on the runner stays.

## Alternatives considered
- **A long-lived bearer runner token** (like a device key). Simple, but the secret crosses the wire on every connect and a leaked copy works anywhere until revoked. Rejected.
- **Runner sessions with rotating refresh tokens** (ADR-0014's model). Built for people and idle locks; a daemon would refresh forever and gain nothing over a key that never leaves the machine.
- **Signed timestamp in the upgrade headers.** No anonymous state either, but the runner must trust a clock: a server or proxy that misreports its time could make it sign timestamps for later use. Replaced by the per-socket challenge.
- **A challenge fetched over HTTP before connecting.** One outstanding challenge per runner lets anyone who knows a runner id keep replacing it, so the runner can never authenticate; several per runner need an anonymous budget. Replaced by the per-socket challenge.
- **mTLS with client certificates.** Strong, but needs a CA in the control plane and certificate rotation; the Tailscale/https rule plus a signed challenge gives the same assurance for one owner.
