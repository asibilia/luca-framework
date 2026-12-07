---
'@alecsibilia/ui-kit': patch
'@alecsibilia/oxlint-plugin-ui-kit': patch
'@luca/ui-kit-demo': patch
---

The kit's guides now ship in the package, in `docs/` (they moved from the repo's `docs/guides/` to `packages/ui-kit/docs/`), with the UI kit advocate: a Claude Code subagent (`agents/ui-kit-advocate.md`) that reviews a plan against the kit and says what to do instead, reading the README and guides fresh from `node_modules/@alecsibilia/ui-kit/` each run. `ui-kit advocate install [--force]` copies it into the app's `.claude/agents/`.
