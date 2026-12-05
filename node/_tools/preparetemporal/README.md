# Temporal compatibility patch

Temporal Server v1.32.2 uses the earlier OpenTelemetry logging attribute API. The patch changes its wide event producers and their tests to use the attribute package in OpenTelemetry 1.47.0. The patch also regenerates the operator client, metrics and retry wrappers using the server's own generator against Temporal API 1.64.4. The node and the Temporal spike share this copy. Upstream source is MIT-licensed. Its archive includes the license.

Run `go run ./_tools/preparetemporal` from the node folder before standalone Go commands. The preparer downloads the pinned Go module, checks its module checksum, applies the tracked patch to a private temporary folder, and renames the result into the local build tree. The patch digest identifies the directory in both go.mod files. Concurrent builds can reuse a completed copy.

The patch is based on upstream commit `6d085822273f4336796e6959c73ab1d14a23eb77`. To update it, edit a clean checkout of that tag, run the wideevents tests and export the source and module changes with `git diff`. Update the digest prefix in both replacement paths. When an upstream release supports the fixed SDK, remove the replacements and preparer together, then run the Temporal conformance tests and the unfiltered Go vulnerability check.

[Upstream release](https://github.com/temporalio/temporal/releases/tag/v1.32.2)

The upstream Go manifest pins the module the preparer downloads. It also lets OSV scan Temporal itself when Go resolves the application dependency through the patched local directory.
