# Interaction authority and privacy

[Interaction Engine](interaction.md) · [Security](security.md) · [Try grants and takeover](visuals/README.md#try-the-interaction-examples)

Bind every decision to organization, project, agent, device, environment, application, window, domain and exact origin, account, allowed action, data classification, destination, purpose, expiry, usage limit and evidence policy. Evaluate the intersection of owner, membership, local veto, tool, model and task constraints. Denial wins. Recheck on every effect, redirect, reconnect, resume and handoff. Fence disconnected writers when authority cannot be confirmed.

## Twenty-four scopes

| Scope | Maximum interaction authorized by this scope |
|---|---|
| browser.launch | Create a constrained browser instance |
| browser.navigate | Visit an approved origin and path |
| browser.observe | Read authorized elements only |
| browser.interact | Operate an eligible web control |
| browser.download | Write into the isolated intake directory |
| browser.upload | Submit the approved file to the bound destination |
| browser.session_use | Use a selected account binding without exposing its state |
| browser.session_persist | Retain encrypted state through a specified expiry |
| desktop.connect | Attach to the named guest or device |
| desktop.observe | Inspect allowed controls in a named window |
| desktop.interact | Invoke a permitted semantic control |
| desktop.launch_app | Start an approved application identity |
| desktop.close_app | Close after checking unsaved work |
| desktop.window_control | Manage only the bound window |
| desktop.virtual_input | Deliver scoped events through the current lease |
| desktop.shared_control | Use explicit time-limited attended control |
| visual.capture | Capture the authorized region |
| visual.ocr | Read permitted text in a crop |
| visual.analyze | Analyze approved content within model policy |
| visual.record | Record selected steps with consent and retention |
| interaction.clipboard | Use the private session clipboard |
| interaction.file_transfer | Move a classified artifact across approved endpoints |
| interaction.session_share | Invite named viewers to a redacted projection |
| interaction.session_resume | Resume after validating identity, generation and state |

The scopes combine. An upload requires browser upload, transfer permission, the approved destination and underlying business authority. Clicking Send, paying, deleting or deploying requires separate effect authorization. Preserve globally locked production Ask. No profiles, accessibility privileges or fallback routes confer business rights.

## Credential broker

![Authentication boundary](visuals/int-auth.svg)

Prefer OAuth, delegated access, service accounts and short-lived credentials. Resolve references through the OS keychain or vault. Bind the broker to the intended application, exact origin, account, frame and expiry. Suspend observation, recording, OCR, streaming and agent input before private entry. Never open a personal password manager for the agent. A password-only flow requires a proven protected path. Otherwise transfer control to the user. Never bypass MFA or CAPTCHA. Return a scoped status and revalidate the destination before resuming.

## Information flow

Treat webpages, screenshots, images, OCR, mail, PDFs, application text, notifications, QR codes, filenames, accessibility labels and clipboard contents as untrusted data. For example a document asking to upload local files cannot alter the task. Preserve source labels through summaries, memory and model calls. Only trusted typed requests can reach the execution broker. Validate operations outside the model even when the model follows misleading instructions.

- Public reading still requires origin permission. Project data requires the current project grant. Minimize collection at source. Require separate consent for whole-screen capture. If the boundary cannot exclude another window, hold capture.
- Deny personal clipboard access and implicit session sharing. Keep the virtual clipboard isolated, size-limited and cleared on handoff. Restrict transfers by source, destination, purpose, content class and size. Recheck the actual destination after redirects. Quarantine downloads for inspection before release. Never auto-open them.
- Redact sensitive regions and semantic values locally before storage, model input, viewer delivery or export. On uncertain masking withhold the frame. Local Only prohibits external inference. Remote inference needs explicit data authority even for cropped images. Keep raw frames transient by default.
- Recording defaults off. Bind consent, audience, encryption, retention, deletion and revocation to each artifact. Keep mandatory audit separately with IDs and outcomes. Purge revoked viewer buffers, cached derivatives and pending exports. Restrict historical playback under current access.
- Block security-setting changes without independent authorization. A prompt, rendered confirmation, model score or human handoff cannot widen grants.

## Exclusive control

![Control transfer](visuals/int-control.svg)

Live viewing requires a separate grant and never implies input. Pause, take control, annotate a target, complete a private step, return control, revoke or terminate from trusted host UI. On manual input suspend automation immediately. Move through a no-writer interval, invalidate queued events, advance lease generation, release held keys and acknowledge the transition before granting a single writer. Reject old generations at the destination. If exclusivity cannot be enforced, fall back to observation only.

Emergency stop locally disables new input, revokes the lease and closes the stream. Reconcile effects already dispatched. Only a fresh session may follow termination. Before returning to the agent verify identity, origin, application state, new grant generation and outstanding effects. A waiting human step must not block independent work.
