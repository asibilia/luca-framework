---
'@alecsibilia/ui-kit': patch
'@alecsibilia/oxlint-plugin-ui-kit': patch
---

Publish the UI kit and its lint plugin to npm from the release workflow, with the same trusted publishing as `@alecsibilia/luca`. Add `@alecsibilia/ui-kit/test/solid-preload`, a Bun preload that compiles the kit's Solid JSX, so plain Bun (such as `bun test`) can import the view subpaths from the published package.
