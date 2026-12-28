# Extensions: skills, connectors, plugins and marketplaces

**[Security target](../diwan/data-trust.md).** Evaluate packages, tools, layouts and permission growth before activation.

Marketplace installations and portable bundles follow one activation plan. Validate publisher, integrity, permissions, offline completeness and reversible updates. See [setup](../diwan/setup.md) and [component lifecycle](../diwan/lifecycle.md).

**Status:** approved in direction by the owner on 11 November 2026; not implemented. The exact formats and marketplace protocols are confirmed by the decision record in DIW-806 before any code. Community scope. Requirement FR-96. Tasks DIW-806–813 and DIW-815, in the [implementation plan](../superpowers/plans/2026-11-11-extensions.md). It extends the registry in [09](../09-skills-and-plugins.md) and the Skills and connections section of [Settings](settings.md#skills-and-connections).

**Scope diagram:** [from a marketplace to a run](#from-a-marketplace-to-a-run) below; where connector tools are checked is in [where authorisation is enforced](../architecture/security.md#where-authorisation-is-enforced).

## Purpose

Diwan should have a professional extension system: people install skills, connectors and plugins that others have published, the community builds and shares its own, and later Diwan can host a store. **Diwan does not invent a format or a marketplace.** Thousands of skills, tool servers and plugins already exist in the formats the main coding agents use. Diwan reads those formats, connects to the places they are already published, and adds what a supervisor of several agents needs on top: one install that reaches every agent, a review before anything is trusted, and policy over what each extension may do.

## What exists today

| | Today |
|---|---|
| One registry of skills, rules, tool servers and commands, compiled into each agent's own format | Specified ([09](../09-skills-and-plugins.md)); not built (DIW-501) |
| Skills in the `SKILL.md` format; tool servers as Model Context Protocol (MCP) configuration | Specified: these are already the registry's formats |
| Importing from a Git repository or folder; syncing a project's own skill files | Specified in one line; no flow |
| Marketplaces, discovery, plugins as bundles, updates, publishing | Not specified |
| A review before adoption | Specified for skills used to build Diwan ([AI skills](../engineering/ai-skills.md)); proposed for the product in [Settings](settings.md#skills-and-connections) |

## The standards Diwan adopts

| Kind | What it is | Format Diwan reads | Where they are published |
|---|---|---|---|
| **Skill** | Instructions and files an agent loads when a task calls for them | A folder with a `SKILL.md` (name and description in its header) and optional files | Git repositories; plugin marketplaces |
| **Connector** | A tool server that gives agents tools and data from another system | A Model Context Protocol server: a local command or a remote address, with its authorisation | MCP server registries; vendor directories; Git repositories |
| **Command** | A named prompt template | A Markdown file, as agents' own command folders use | Inside plugins |
| **Rule** | Always-on instructions | Markdown, as `AGENTS.md` and its equivalents | Repositories |
| **Plugin** | A bundle of the above, installed and updated as one | A folder with a manifest that lists what it contains | Plugin marketplaces: a Git repository with an index file listing plugins and where each lives |

These are the formats in common use by the agents Diwan runs. **Formats and index files change**, and this document was written without access to the vendors' current documentation, so DIW-806 confirms each one against its published specification, records the versions supported, and is the only place a format detail is fixed.

Rules that follow from adopting, not inventing:

- **Read what exists, unchanged.** An extension written for one agent installs in Diwan without being repackaged. Diwan's own additions (scope, targets, policy) live beside it, never inside it.
- **Write what exists.** An extension authored in Diwan is saved in the standard format, so it can be published to any existing marketplace and used outside Diwan.
- **Compile, not fork.** One installed extension reaches every agent through the compilation step [09 §3](../09-skills-and-plugins.md#3-compilation-per-adapter) already specifies. Where an agent cannot use a kind, the extension is marked unavailable for that agent; it is not silently dropped.
- **No lock-in.** Nothing here needs a Diwan account or a Diwan-hosted service.

## Marketplaces

A **source** is a place Diwan can list extensions from. The owner adds sources; Diwan ships with none that contact a network without the owner's choice.

| Source | What it is | State |
|---|---|---|
| Built-in | The skills and tools that ship with Diwan ([09 §4–§5](../09-skills-and-plugins.md#4-built-in-diwan-skills)) | Specified |
| A folder or archive | For offline and air-gapped use | First delivery |
| A Git repository | One extension, or a marketplace index listing many | First delivery |
| An existing marketplace | The public plugin marketplaces and tool-server registries that agents' vendors and the community run, added by address | First delivery, for the formats DIW-806 confirms |
| A team source | A private Git repository an organisation keeps | Same mechanism as any Git source |
| **Diwan's own store** | A public index that Diwan hosts | **Later**: an optional source like any other, never required, and a separate decision about hosting and moderation |

- **Discover** lists what a source offers, with search, categories and filters. Counts such as installs or ratings are shown only when the source provides them, labelled as the source's own figures.
- A source can be removed; what was installed from it stays, pinned, and is marked as no longer tracked.
- A source's listing is untrusted text: names, descriptions and icons are rendered inertly and bounded.

## Installing: review, then trust

Every installation passes the same four steps, whatever the source.

1. **Fetch** to a staging area on the server or a machine, through the hardened Git path. Nothing from the extension runs.
2. **Show** exactly what it contains: its instructions; every script and what it would run; for a connector, the command or address, the tools it offers and the access each asks for; the licence; the author and the exact revision.
3. **Approve.** The owner chooses the scope (global, workspace, project, agent) and the agents it targets. Installing is a policy-checked action, `extension.install`, default Ask.
4. **Pin** to the digest of what was shown. What runs is what was reviewed.

- **Updates are new reviews.** Diwan shows what changed between the pinned and the new revision and asks again. Nothing updates itself.
- **Trust levels** are facts, not badges: *built-in*, *from a source you added*, *authored here*. Diwan does not vouch for third-party extensions and says so.
- **An extension that loads its instructions from the network at run time** cannot be reviewed and is refused.
- **Removed or changed upstream.** If a pinned revision disappears or its source marks it withdrawn, Diwan warns and keeps the installed copy until the owner decides.

## Permissions

An extension gets no power by being installed.

- **Connectors.** Each tool a connector offers is an action with a risk and a mode. A default by risk and an override per connector are policy rules ([Settings](settings.md#skills-and-connections)); a lock at a wider scope holds. A connector's credentials stay on the machine that uses them and never reach a model.
- **Skills, rules and commands** are text for a model. They cannot grant a permission; anything they lead an agent to do still passes policy.
- **Scripts** inside a skill run only as an agent's own command would: in the run's sandbox, under the runner's command and path rules (DIW-402).
- **Lockdown** turns every connector off ([Settings](settings.md#autonomy-and-policy-lockdown)).
- Extension content is untrusted input throughout: it can carry prompt injection, and it never changes an agent's rules or permissions ([secure development §3](../engineering/secure-development.md#3-agents-that-work-here-and-agents-diwan-runs)).

## Building and publishing

- **Create** a skill, command or rule in Diwan from a template, with a validator for the format and a test run against a chosen agent.
- **Package** several into a plugin with its manifest.
- **Export** as a folder or archive in the standard format, or **publish** by pushing to a Git repository the owner controls, with a marketplace index entry generated for it. Publishing to a third party's marketplace follows that marketplace's own process; Diwan prepares the files.
- **Version** with semantic versions; a run records the version of every extension it used, as [09 §2](../09-skills-and-plugins.md#2-registry) already requires.

## From a marketplace to a run

```mermaid
flowchart LR
  sources["Sources<br/>folder · Git · existing marketplaces<br/>later: Diwan's store"]
  discover["Discover<br/>search, categories"]
  stage["Fetch to staging<br/>nothing runs"]
  review["Review<br/>contents, scripts, tools,<br/>access, licence, revision"]
  policy["Policy engine<br/>extension.install"]
  registry[("Registry<br/>pinned by digest,<br/>scope and targets")]
  compile["Compile per agent<br/>at run start"]
  agent["Agent in its sandbox"]
  toolpolicy["Policy engine<br/>each connector tool:<br/>risk and mode"]
  author["Authored in Diwan<br/>validate, test"]
  publish["Export or publish<br/>standard format"]

  sources --> discover
  discover --> stage
  stage --> review
  review --> policy
  policy -->|"approved"| registry
  author --> registry
  registry --> compile
  compile --> agent
  agent -->|"calls a tool"| toolpolicy
  registry --> publish
  publish -.-> sources

  classDef planned stroke-dasharray: 5 5
  class sources,discover,stage,review,registry,compile,author,publish planned
```

Everything dashed is specified and not built.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| A source cannot be reached | Its listing shows the last copy with its time; installed extensions are unaffected |
| The fetched content does not match the listing | The install stops and says so |
| A format Diwan does not support, or a newer version of one | Refused, with the format and version named |
| An agent cannot use a kind | Shown as unavailable for that agent; other agents still receive it |
| A connector fails to start or needs sign-in | Its state says so; the run continues without it and the Timeline records that |
| An update is declined | The pinned version stays in use |

## Acceptance evidence

- A skill published for one agent installs unchanged and reaches a run on another agent.
- A plugin from an existing public marketplace lists, shows its contents, installs after approval, and is pinned to the digest shown.
- Installed content that differs from what was shown is refused (a test swaps the content between review and install).
- No script from an extension runs before approval.
- A connector's tool is refused when its mode is Off, and asks when it is Ask; its credentials never appear in a model's input or a log.
- An extension authored in Diwan exports to a folder that the reference agent loads without Diwan.
- Everything works with the network disabled, from a folder source.
- English and Arabic, light and dark; extension names and descriptions in either script keep their direction.

## Open decisions

1. **Which marketplaces are suggested** when the owner opens Discover for the first time. Proposed: none are contacted until chosen; a short list of well-known ones is offered to add.
2. **Diwan's own store.** Proposed: later, after the install and publish flows are in use; it needs its own decision on hosting, moderation and who may publish.
3. **Automatic checks during review** (for example flagging a script that reaches the network). Proposed: yes, as hints beside the contents; they never replace showing the contents.

## Out of scope

Paid extensions and revenue sharing. Extensions that change Diwan's own interface or server (that is the public extension API, [24](../24-extensions-and-distributions.md), P40). Reviewing third-party extensions on the owner's behalf.
