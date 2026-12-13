# DIW-747 release checks

PR #162 merged after all applicable checks passed. Main exposed two additional release failures. Git closed a long squash message pipe early when the DCO checker found a match, and Fedora 45 selected oo7 instead of the provisioned GNOME Keyring.

The long signed squash and body-only sign-off tests reproduced both checker defects on macOS and Fedora. All five tests now pass on both. The corrected checker accepted the real merge and the follow-up commits. After provisioning and reboot, Fedora selected GNOME Keyring and passed three real adapter round trips. ShellCheck and local pnpm verify passed, including 53 cached workspace tasks and fresh Go race tests.

Check the PR and main results, remove this file when ready, and verify the release jobs after the authorized merge. Keep the main ruleset unchanged.
