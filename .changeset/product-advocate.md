---
'@luca/engine': patch
---

Adds the product advocate, `/luca-product-brief`, and advocates in `/luca-spec-check` (#846). The product advocate (`luca-product-advocate`) is a read-only Claude Code subagent, the same in every repo, that reviews a plan against the repo's `docs/product-brief.md` and says what to do instead; `luca init`, `luca upgrade` and `luca doctor --fix` copy it to `~/.claude/agents/`. `/luca-product-brief` interviews the owner and writes that brief. `/luca-spec-check` still runs its three fresh readers, and now also the UI kit advocate when the repo depends on `@alecsibilia/ui-kit` and the product advocate when the brief exists, in one report with each finding tagged by its reviewer.
