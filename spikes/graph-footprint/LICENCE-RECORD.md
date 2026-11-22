# Licence record for the P01 review (DIW-951)

What applies to downloading and running what this spike downloads, recorded on 22 November 2026 from the files themselves and the publishers' pages. **No legal conclusion is drawn here**: this is the input to the licence review P01 in the [platform plan](../../docs/superpowers/plans/2026-11-10-platform-expansion/README.md), which [ADR-0026](../../docs/adr/0026-replaceable-engines.md) requires before the first release that includes Neo4j.

## What is downloaded

| Download | From | SHA-256 (as published, checked by the spike) |
|---|---|---|
| Neo4j Community 2026.10.2, `neo4j-community-2026.10.2-unix.tar.gz` (245,822,005 bytes, published 6 November 2026) | `https://dist.neo4j.org/` | `fcbccee832175fd8b873ca7d8228dbde4cb5cce43f9053833cc7517dc4dd6f31` (`.sha256` beside it) |
| Eclipse Temurin JRE 21.0.11+10, Linux aarch64 | GitHub releases of `adoptium/temurin21-binaries` | `fa23d9d9945053e67bcc7638410eabf1e17a7672c7c95a24f70cd08b8407d36e` (Adoptium API) |
| Eclipse Temurin JRE 21.0.11+10, macOS aarch64 (host trial only) | same | `4b7a8cd23102c251c8b8be42a9a5f1263fb337cf1037f6f64b25f3070efe4b76` |

The direct download from `dist.neo4j.org` shows no terms and asks for no acceptance; it is a plain file. The Neo4j deployment centre page (`neo4j.com/deployment-center/`) was read and no download terms could be quoted from it.

## What the files say

| File in the archive | What it is | SHA-256 of the file |
|---|---|---|
| `LICENSE.txt` | GNU General Public License, version 3, 29 June 2007 | `8e1bb72dd89711d9612ea2749c906e4b17760245f4ffdfcc237219f4df48e440` |
| `ThirdPartyLicenses.txt` | Licences of bundled third-party libraries (starts with the Apache Software License 2.0 list) | `f115b2b4b1e417915a39c479677f740b23776d202cdedd6ec15943ea1ad7d7a5` |
| `packaging_info` | `Version: 2026.10.2`, `Edition: Community`, `Package Type: tar` | — |
| `labs/apoc-2026.10.2-core.jar`, `labs/LICENSE` | APOC core, "supported by Neo4j Labs"; `labs/LICENSE` is the Apache License 2.0. Not loaded unless moved to `plugins/` | `5549f4c9cb9ec67e7cd9bfc6dad47c98ca9c765b7b1d4c3afe3752a332172b7a` |
| `products/neo4j-graph-data-science-2026.10.2.jar` → `LICENSE.txt` | Begins: "NEO4J, INC. PRE-RELEASE AGREEMENT FOR NEO4J SOFTWARE … BY CLICKING "I ACCEPT," "CREATE", OR PROCEEDING WITH THE INSTALLATION OF THE NEO4J ENTERPRISE SOFTWARE …". Its `NOTICE.txt` says the bundled Neo4j graph database is licensed under GPL version 3, and that a commercial agreement, where one is executed, supersedes the GPL. Not loaded unless moved to `plugins/` | `271ff7f087a9b0fe26e375a9437f1c5c01ce0774b4316acbbd7bfcc2e5e58589` |
| `products/neo4j-genai-plugin-2026.10.2.jar` → `LICENSE.txt` | The same GPL version 3 text as `LICENSE.txt` | `8e1bb72dd89711d9612ea2749c906e4b17760245f4ffdfcc237219f4df48e440` |
| `plugins/` | Only `README.txt`: nothing is loaded by default | — |
| Temurin JRE `legal/java.base/LICENSE` | GNU General Public License, version 2, with the Classpath Exception (`ADDITIONAL_LICENSE_INFO`) | — |

Neo4j's legal-terms page (`neo4j.com/licensing/`, which redirects to `neo4j.com/legal-terms/`, modified 11 September 2026) lists "Neo4j Community Edition (GPL v3)" under *Developer offerings*, linking to `github.com/neo4j/neo4j`, and says of that list: "These are generally provided for free and internal, non-production use, but the specific terms of each linked license define the full permitted usage." For the self-managed commercial editions it lists the Neo4j Software Agreement and the Neo4j Software Evaluation Agreement.

## How the spike runs it, for the review to consider

- The node downloads the archive and the Java runtime; neither is linked into or shipped inside the node's binary (ADR-0026 point 10). The spike checks each archive's SHA-256 before unpacking.
- It runs Neo4j as a separate program with its own configuration; nothing in `labs/` or `products/` is moved to `plugins/`, so APOC, Graph Data Science and the GenAI plugin are not loaded.
- `dbms.usage_report.enabled=false` is set: Neo4j's shipped configuration has the line commented out, so usage reports are on unless the node turns them off.
- Neo4j's browser interface and HTTP are turned off (`server.http.enabled=false`); Bolt listens on 127.0.0.1 only.

## Questions for P01 (not answered here)

1. Do the GPL version 3 terms of Community Edition place any obligation on the node, which starts Neo4j as a separate program and talks to it over Bolt?
2. Does the presence of the Graph Data Science jar, with its pre-release agreement, in the Community archive matter when the node never loads it? Should the node delete `products/` after unpacking?
3. The legal-terms page's wording "internal, non-production use" for developer offerings: how does it relate to the GPL text, which the same sentence says defines the permitted usage?
4. The Temurin runtime under GPL version 2 with the Classpath Exception: any obligation when the node downloads it on the user's machine?
