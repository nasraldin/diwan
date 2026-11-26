# Composer: the message box and its controls

**Status:** approved target requirements (owner, 11 November 2026); not implemented beyond the basic text box. Community scope. Requirement FR-92. Tasks DIW-769–775, in the [implementation plan](../superpowers/plans/2026-11-11-composer.md).

**Scope diagram:** [what each control reads and sets](#what-each-control-reads-and-sets) below. It sits in front of the [Assistant and notifications](../architecture/target-architecture.md#assistant-and-notifications-planned) components and the [supervision components](../architecture/target-architecture.md#supervision-components-planned).

## Purpose

The composer is where the owner talks to Moca Studio's supervisor, the [Assistant](../18-assistant.md), and where a run is started or redirected. Coding tools put a row of controls around their message box: where the work runs, which repository, which model and how hard it thinks, how much of the plan's limit is left, attachments, commands and connectors. Moca Studio's composer needs the same reach, with one difference that shapes all of it:

**Moca Studio supervises many agents from several providers.** The composer does not belong to one vendor's model. Its model list is built from the provider accounts the owner has (Claude, OpenAI's Codex, Gemini, a local model), and every option it shows (effort levels, limits, tools) is whatever **that** provider and model actually offer. Nothing vendor-specific is hard-coded.

## What exists today

| Control in the reference | Moca Studio today | State |
|---|---|---|
| Text box, send | `Composer` in `packages/ui` (library `70:1268`): single-line input, send, optional attach and microphone buttons that do nothing by themselves, a hint, disabled. Used only in the first-run conversation | **Built**, basic |
| The Assistant's composer | [S16](../screens/S16-assistant.md) specifies multiline input, attach (task, file, screenshot), voice dictation on macOS, suggestion chips, a context chip and a quick/deep toggle. Designed in Figma | Specified and designed; **not built** (the Assistant is DIW-217) |
| Start a run | A form: machine, agent, folder, title, prompt (`apps/desktop/src/renderer/start-run.tsx`) | **Built**; no model choice |
| Redirect a run | S04's footer composer | Specified; not built (DIW-216) |
| Model picker | The adapters accept a model (`--model`), but no contract, API or screen lets the owner choose one. No list of models exists anywhere | **Not built, not specified** |
| Effort level | Nothing | **Not built, not specified** |
| Plan usage limits and reset times | `ProviderAccount.limits` and `resetAt` are in the contract; the Claude Code adapter reads the limit status and reset time. Nothing shows them, and nothing stores a per-window reading | Contract only |
| Where the work runs | The machine field in the start-run form | Built for runs; not in a composer |
| Repository or project | The folder field in the start-run form; S16's context chip | Built for runs; chip not built |
| Attach files or photos | S16 and the Attachment Chip (library `116:137`) | Designed; not built |
| Slash commands | The registry has a `command` kind ([09](../09-skills-and-plugins.md)); basic mode has a grammar ([18 §4.5](../18-assistant.md#45-basic-mode-no-ai-available)); ⌘K is [S10](../screens/S10-command-palette.md). No "/" menu in a composer | **Not specified** |
| Connectors on or off | The registry has an `mcp` kind; connectors are [P35](integrations-sync-and-migration.md). No per-conversation switch | **Not specified** |
| Permission mode | Presets (Supervised, Balanced, Autopilot) in [07 §8](../07-settings-and-policies.md#8-presets-and-global-controls). Not shown in a composer | Specified elsewhere; not in the composer |
| Microphone | S16: dictation on macOS; iOS push-to-talk is DIW-307 | Specified; not built |

So the message box exists, the Assistant's composer is designed, and the controls that make it a supervisor's console (model, effort, limits, commands, connectors, the autonomy indicator) are neither specified nor built. This document specifies them.

## Principles

- **One composer.** The same component serves the Assistant, starting a run and redirecting a run. Each place turns on the controls it needs; none builds its own.
- **Options come from the provider, by way of the adapter.** A model, an effort level or a limit window is shown only if the adapter for that provider reported it. An option one provider has and another lacks simply does not appear for the other.
- **Automatic by default.** The default is Moca Studio's own routing: quick or deep, first available account in the chain ([18 §4.3](../18-assistant.md#43-per-message-routing)). Choosing a model is an override for one conversation or run, never a requirement.
- **The composer never grants anything.** It can narrow what the supervisor uses (turn a connector off, choose a smaller scope). It cannot widen permissions: autonomy changes go through the policy path, and a model cannot be chosen that the account or policy does not allow ([P4](../01-vision-and-principles.md)).
- **Say what will happen before it is sent.** Which model, which account, where it runs and which project are visible in the composer before the owner presses send.
- **Nothing leaves the machine silently.** Dictation is on-device unless the owner chooses otherwise; an attachment goes only to the provider that answers, and the composer names it.

## The controls

The layout and copy are a design task (DIW-769). This section fixes what each control does.

### Model

- **The list.** Grouped by provider account: every account the Assistant profile's chain may use ([18 §4.1](../18-assistant.md#41-profile)), with the models that account offers. An account that is Cooling, Exhausted, Disabled or in Error is listed, not selectable, and says why and until when.
- **Automatic** is first and is the default: quick or deep by routing, with the existing quick/deep toggle. It shows which model answered under each message, as S16 already specifies.
- **Pinning a model** applies to this conversation or run. Fallback still exists: if the pinned account hits its limit, Moca Studio may continue on the next account only as policy `provider.fallback` allows, and when the next model is less capable it says so before continuing ([06](../06-agents-and-providers.md#supervisor-and-execution-placement)).
- **Where the list comes from.** Each adapter reports the models its signed-in CLI or account offers. Where a provider cannot list its models, the owner adds model ids to the account by hand, and those are marked as entered by the owner. Moca Studio ships no built-in list of model names: it would be wrong within weeks.
- A local model appears like any other account once DIW-509 exists.

### Effort

Some models accept a setting for how much they reason. Its levels and names differ by provider.

- Shown only when the chosen model reports effort levels, with that provider's own level names, in that provider's order, and its default marked.
- With **Automatic**, effort is not shown: quick or deep is Moca Studio's own, provider-neutral choice, and routing sets the effort.
- Higher effort costs more and uses limits faster; the control says so.
- Other provider-specific options (a fast mode, for example) follow the same rule: shown only when the model reports them. Multi-agent orchestration is not a composer switch in Moca Studio: assigning work to several agents is the dispatcher's job ([05 §5](../05-agentic-scrumban.md#5-who-picks-the-next-task)).

### Limits

A small indicator beside the model opens a popover for the account that will answer.

- One row for each limit window the account has: its name as the provider gives it (for example a five-hour window, a weekly window), how much is used, and when it resets.
- **Used** is shown only as well as it is known: exact when the provider reports it, "≈" with the existing learned estimate ([06 §7](../06-agents-and-providers.md#7-usage--credits)) when it does not, and "not reported" when there is neither. The reset time is shown whenever the provider states it.
- An API-key account shows spend against its budget instead of windows.
- **See all** opens Usage ([S08](../screens/S08-usage.md)). The popover is a view of the same data, not a second source.

### Where

Where the work this message starts will run.

- **Automatic** (default): the dispatcher chooses, once it exists (DIW-404). Until then the default is the machine the owner last used.
- A specific machine, with its state (online, offline) and capacity.
- An isolation class (worktree today; a managed environment when P07–P13 exist). An option that the host cannot provide is shown as unavailable, never silently replaced ([execution environments](execution-environments.md)).
- For a question that starts no work, this control is hidden.

### Scope

The workspace and project (or, for a run on a local folder, the folder) the message is about. Opening the composer from a task or project sets it, as S16's context chip already describes. Changing it changes what the supervisor may read and act on for this message; it never reaches beyond what the owner can see.

### Attachments

Tasks, files and screenshots, as S16 specifies, shown as Attachment Chips.

- A file is read through the main process and sent only with this message, to the provider that answers; the composer names that provider beside the chips. A local-only project warns before a file from it goes to a cloud provider.
- Size and count are bounded (20 files, 10 MiB each); an image is accepted only when the chosen model reports that it reads images.
- An attachment is never executed and never used as an instruction source: it is data ([secure development §3](../engineering/secure-development.md#3-agents-that-work-here-and-agents-moca-studio-runs)).

### Commands

Typing `/` at the start of a message opens a menu.

- It lists the Assistant's basic-mode intents ([18 §4.5](../18-assistant.md#45-basic-mode-no-ai-available)) and the `command` entries in the registry ([09](../09-skills-and-plugins.md)) that apply to the current scope.
- A command is a shortcut for a typed action: it goes through the same policy check and confirmation card as the same action asked in words. It adds no power.
- The menu filters as the owner types, works by keyboard, and shows each command's one-line description in the app's language. The command names themselves are identifiers and stay left to right.
- ⌘K ([S10](../screens/S10-command-palette.md)) remains the place for navigation; the two share one list of commands.

### Connections

Which tool servers and connectors the supervisor may use for this conversation.

- Opened from the composer's add (+) menu, beside attaching a file, a task or a screenshot; the menu shows how many connections are on.

- Lists only connections that are already set up and allowed for this scope. Each has a switch; turning one off narrows this conversation and nothing else.
- Turning on a connection that is not yet allowed is not possible here: **Manage** opens the settings where it is added and approved.
- Each shows its state: connected, needs sign-in, failed.

### Autonomy

A chip shows the preset in effect for the current scope (Supervised, Balanced or Autopilot) and whether it is locked. It opens the explanation of where the value comes from ([07 §2](../07-settings-and-policies.md#2-scopes-inheritance-locks)). Changing it is a policy change, which always asks; the composer links to it and does not change it in place.

### Voice

A microphone button dictates into the text box on macOS. Recognition runs on the device. If on-device recognition is not available for the language, the button says so; it does not fall back to a network service. The text is inserted for the owner to review and is never sent automatically. iOS push-to-talk is DIW-307.

### The text box

Multiline, growing to a limit and then scrolling; Enter sends and Shift+Enter makes a new line, with the reverse available as a setting; a draft survives closing the panel; while a message is being answered the send button becomes Stop. Mixed English and Arabic text keeps each run's direction, and code, paths and keys stay left to right.

## What each control reads and sets

```mermaid
flowchart LR
  subgraph composer["Composer"]
    text["Text, attachments, command"]
    model["Model and effort"]
    limits["Limits popover"]
    where["Where"]
    scope["Scope"]
    conns["Connections"]
    auto["Autonomy chip"]
  end
  accounts[("Provider accounts<br/>state, models, limit windows")]
  adapters["Adapters<br/>report models, options, limits"]
  machines[("Machines<br/>state, capacity")]
  registry[("Registry<br/>commands, tool servers")]
  policy["Policy engine"]
  assistant["Assistant service<br/>routing and fallback"]
  runs["Run routes"]

  adapters --> accounts
  accounts --> model
  accounts --> limits
  machines --> where
  registry --> conns
  registry --> text
  policy --> auto
  text --> assistant
  model -->|"automatic, or a pinned choice"| assistant
  scope --> assistant
  conns -->|"narrowing only"| assistant
  where --> runs
  model --> runs
  assistant -->|"every action"| policy

  classDef planned stroke-dasharray: 5 5
  class registry,assistant,conns planned
```

The composer reads from stores and sets the request. It writes no setting and no rule. Dashed parts do not exist yet (the Assistant is DIW-217, the registry DIW-501).

## Domain and contracts

Additive; no existing field changes meaning.

- **`ProviderModel`**: `id` (the provider's exact model id), `label`, `source` (`reported` · `owner`), `readsImages` (nullable), `options`: `effort` (ordered list of `id` and `label`, with the default; nullable) and other reported options as named booleans. On **`ProviderAccount.models`** (list, empty until reported).
- **`AccountLimitWindow`**: `name`, `window` (duration, nullable), `usedFraction` (nullable), `exact` (boolean), `resetsAt` (nullable), `observedAt`. On **`ProviderAccount.windows`**. It complements `limits` (the learned estimates), which stay.
- **`ModelChoice`**: `automatic` with a tier (`quick` · `deep`), or `pinned` with `accountId`, `modelId` and `effort` (nullable). Validated on the server against the account's reported models: an unknown model or level is refused, never passed through.
- **`StartRunRequest`** and **`RunSpec`** gain `model` (`ModelChoice`, optional; absent means the adapter's default, as today).
- **Assistant message request** (defined with DIW-217): `modelChoice`, `scope`, `attachments`, `connections` (the ones left on).
- **Runner scan** reports each account's models and options, and each limit reading it sees.

## Security and privacy

- A pinned model, effort level, connection or scope is validated on the server against what the account, the scope and policy allow. The client's list is a convenience, not the check.
- Model ids, labels and option names come from a CLI's output: they are length-capped, validated and rendered inertly.
- Attachments are read by the main process, never by the renderer; paths are checked; nothing is uploaded until send.
- Dictation audio never leaves the device and is not stored.
- The composer shows no secret: accounts appear by label, never by key.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| No account can answer | The Assistant is in basic mode ([18 §4.5](../18-assistant.md#45-basic-mode-no-ai-available)); model, effort and limits are hidden; commands still work |
| The pinned account starts cooling mid-conversation | The composer shows it with its reset time; the next message follows the fallback policy and says which model will answer |
| An adapter reports no models | The account offers its default only, labelled as the provider's default; the owner may add model ids |
| A limit reading is stale | It shows when it was observed; after the reset time passes it is cleared, not kept |
| A connection fails | Its switch shows the failure; the message can still be sent without it |
| A machine goes offline after it was chosen | Sending is refused with the reason, and the choice returns to Automatic |
| An attachment is too large or unreadable | It is refused at once with the reason; nothing is sent |

## Acceptance evidence

- With a Claude and a Codex account, the model list shows two groups, each with that provider's models; the effort control shows different levels for each, and none for a model that reports none.
- A model id that the account does not list is refused by the server.
- A cooling account is listed, not selectable, with its reset time; the limits popover shows the same time.
- A limit window with no reported usage shows no percentage.
- Turning a connection off removes it from that conversation's requests and from no other.
- A `/` command and the same request in words produce the same confirmation card and the same policy decision.
- Dictation works with the network disabled, and is unavailable, in words, for a language without on-device support.
- Every control works by keyboard, has a text name for a screen reader, and has snapshots in English left-to-right and Arabic right-to-left, light and dark.

## Decisions

Decided by the owner on 11 November 2026.

1. **A pinned model and quick/deep.** Automatic keeps the quick/deep toggle. Pinning a model hides it and shows effort instead.
2. **Where the pin lives.** This conversation or this run only. There is no saved default model.
3. **Models a provider cannot list.** The owner types the model id into the account. Moca Studio keeps no list of its own.
4. **Dictation.** On-device only, macOS first, with no network fallback.
5. **A file from a local-only project sent to a cloud provider.** Warn, and let the owner continue.
6. **Enter to send.** Enter sends and Shift+Enter makes a new line, with a setting to swap them.

How each agent CLI lists models, sets effort and reports limits is still unverified; DIW-771 records it, and this approval does not confirm it.

## Out of scope

Choosing models for the agents a task runs with: that is the agent profile's chain ([06](../06-agents-and-providers.md)). Adding or approving connectors (P35, settings). Changing a preset in place. Multi-agent orchestration switches. Voice replies. The phone's composer (DIW-303, DIW-307), which reuses these contracts.
