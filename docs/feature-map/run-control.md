# Run control

How a run gets stuck and moves on, survives a crash, reads its config, waits on limits, counts its tokens, and is looked back on.

## Stuck work and replies

Stuck work is told to the spec's owner as a comment, the rest of the run keeps building, and the owner's replies (`retry`, `skip`, `stop`, `ship`) move it on, with the `/luca-unstick` skill to read why.

Reached by: a "Needs you" card and its reply buttons on the board, a reply on the spec issue, or `/luca-unstick`.

Tests:

- `packages/engine/src/core/decide-stuck.test.ts`
- `packages/engine/src/core/decide-stuck-retry.test.ts`
- `packages/engine/src/core/decide-stuck-skip.test.ts`
- `packages/engine/src/core/decide-stuck-setup-file.test.ts`
- `packages/engine/src/core/decide-stuck-owner-change.test.ts`
- `packages/engine/src/core/decide-stuck-final-review.test.ts`
- `packages/engine/src/core/decide-stuck-undo.test.ts`
- `packages/engine/src/core/stuck-format.test.ts`
- `packages/engine/src/core/stuck-worktree-text.test.ts`
- `packages/engine/src/core/run-stuck.e2e.test.ts`
- `packages/board/server/reply-actions.test.ts`
- `packages/board/server/reply-post.test.ts`
- `packages/engine/skills/luca-unstick/skill-text.test.ts`
- `packages/engine/skills/luca-unstick/scripts/stuck-summary.test.ts`
- `packages/engine/skills/luca-unstick/scripts/stuck-summary-runs.test.ts`
- `packages/board/server/board-panel-state.test.ts`

## Watching a run

The `/luca-watch` skill is a watcher: it follows a run's journal in five-minute waits, answers routine stuck items itself within a budget of two unattended retries per item, resumes once after a network wait gave up, and hands every serious item to the spec's owner. Every way a run ends journals one `run_ended`, so the watcher can tell a finished run from a crashed one.

Reached by: `/luca-watch [run id]` in Claude Code or a Paseo chat; `run_ended` in every finished run's journal.

Tests:

- `packages/engine/skills/luca-watch/skill-text.test.ts`
- `packages/engine/skills/luca-watch/scripts/wait-for-change.test.ts`
- `packages/engine/skills/luca-unstick/scripts/stuck-records.test.ts`
- `packages/engine/src/core/run-ended.test.ts`
- `packages/engine/src/core/run-ended.e2e.test.ts`

## The engine's own retry of a routine stuck

A routine stuck item (a ticket, the final review, or the run) is retried once by the engine itself, with a comment on the spec issue and an `auto_retried` record, unless `auto_retry` is `false`; a second stuck of the same item waits for the owner. The board shows the comment as a chat row and puts stuck work in Needs you only once it is reported.

Reached by: any run whose ticket, final review, or PR step gets stuck for a routine reason; `auto_retry` in a repo's `.luca/config.json`.

Tests:

- `packages/engine/src/core/auto-retry-ticket.test.ts`
- `packages/engine/src/core/auto-retry-items.test.ts`
- `packages/engine/src/core/run-auto-retry.e2e.test.ts`
- `packages/engine/src/config/engine-config.test.ts`
- `packages/engine/src/config/config-reload.test.ts`
- `packages/engine/src/core/decide-config-reload.test.ts`
- `packages/board/server/auto-retry-panel.test.ts`

## Looking back at a run

The `/luca-retro` skill reads finished runs' journals and suggests changes to the agents' environment, ranked by how serious the problem was.

Reached by: `/luca-retro [run id ...]` in Claude Code.

Tests:

- `packages/engine/skills/luca-retro/skill-text.test.ts`
- `packages/engine/skills/luca-retro/scripts/retro-summary.test.ts`

## A cold read of a spec

The `/luca-spec-check` skill gathers a spec and its tickets and hands them to three fresh, read-only readers, plus the advocates that apply (the UI kit advocate when the repo depends on the kit, the product advocate when it has `docs/product-brief.md`), before the owner adds `ready-for-agent`, shows one report, and posts it on the spec issue only after a yes.

Reached by: `/luca-spec-check [spec issue number]` in Claude Code.

Tests:

- `packages/engine/skills/luca-spec-check/skill-text.test.ts`
- `packages/engine/skills/luca-spec-check/scripts/spec-bundle.test.ts`

## The product brief and the product advocate

The `/luca-product-brief` skill reads the repo's docs, interviews the owner briefly, and writes `docs/product-brief.md`: the product's goals, users, what must not break, and non-goals. The product advocate (`luca-product-advocate`, installed by `luca init`) reviews a plan against that brief, and `/luca-spec-check` runs it when the brief exists.

Reached by: `/luca-product-brief` in Claude Code, then the `luca-product-advocate` subagent or `/luca-spec-check [spec issue number]`.

Tests:

- `packages/engine/skills/luca-product-brief/skill-text.test.ts`

## Crash recovery and resume

The journal records every step, so a run that crashed picks each ticket up from its last checkpoint, redoes a half-done step without repeating what it already did, and gives up after three crashes in a row.

Reached by: `luca-run --resume <run id>`, or the board restarting a run whose engine is gone.

Tests:

- `packages/engine/src/journal/journal.test.ts`
- `packages/engine/src/journal/journal-replay.test.ts`
- `packages/engine/src/journal/journal-replay-provider.test.ts`
- `packages/engine/src/core/decide-crash-recovery.test.ts`
- `packages/engine/src/core/run-crash-recovery.test.ts`
- `packages/engine/src/core/run-crash-recovery.e2e.test.ts`
- `packages/engine/src/core/run-crash-recovery-git.e2e.test.ts`
- `packages/board/server/engine-restart.test.ts`
- `packages/board/server/engine-restart-not-restarted.test.ts`
- `packages/board/server/engine-restart-failures.test.ts`
- `packages/engine/src/journal/agy-replay-provider.e2e.test.ts`

## The engine config and its reload

The engine reads a repo's `.luca/config.json`, and a resumed run takes the new build fields and keeps the rest as the run started with it.

Reached by: `.luca/config.json` in a repo; a config reload happens on every resume.

Tests:

- `packages/engine/src/config/engine-config.test.ts`
- `packages/engine/src/config/engine-config-provider.test.ts`
- `packages/engine/src/config/config-reload.test.ts`
- `packages/engine/src/core/decide-config-reload.test.ts`
- `packages/engine/src/cli/run-config-reload.e2e.test.ts`
- `packages/board/server/config-reload-panel.test.ts`
- `packages/engine/src/config/agy-config-override.e2e.test.ts`

## Plan limits, limit waits and the usage line

A run pauses in a limit wait when the plan's limit is hit or Luca's use reaches the usage line, carries on by itself after, and stops for good on any sign of per-token billing.

Reached by: any run that meets a plan limit; the board shows a limit-wait banner and the usage line setting.

Tests:

- `packages/engine/src/core/decide-limits.test.ts`
- `packages/engine/src/core/decide-limits-usage.test.ts`
- `packages/engine/src/core/decide-plan-readings.test.ts`
- `packages/engine/src/core/limit-wait.e2e.test.ts`
- `packages/engine/src/core/run-limit-many-tickets.e2e.test.ts`
- `packages/engine/src/limits/limit-wait.test.ts`
- `packages/engine/src/limits/plan-usage.test.ts`
- `packages/engine/src/core/decide-usage-line.test.ts`
- `packages/engine/src/core/decide-usage-line-provider.test.ts`
- `packages/engine/src/core/usage-line-engine.test.ts`
- `packages/engine/src/core/usage-line-wait.test.ts`
- `packages/engine/src/limits/usage-line.test.ts`
- `packages/board/server/usage-line-panel.test.ts`
- `packages/board/server/board-panel-state-usage.test.ts`
- `packages/board/server/board-panel-state-waits-and-stops.test.ts`
- `packages/engine/src/agents/agy-stream-quota.e2e.test.ts`
- `packages/engine/src/agents/agy-stream-quota-boundaries.e2e.test.ts`
- `packages/engine/src/core/agy-workflows.e2e.test.ts`
- `packages/engine/src/core/agy-workflows-lenses-quota.e2e.test.ts`

## GitHub network errors and the network wait

A `gh` call that can't reach GitHub is retried, and a step that still fails on the network makes the run wait for GitHub, trying the step again every minute for up to 15 minutes, before it crashes; the board shows "Waiting for GitHub to be reachable" meanwhile.

Reached by: any run during a GitHub outage; the run header on the board.

Tests:

- `packages/engine/src/tracker/github-tracker-retry.test.ts`
- `packages/engine/src/core/network-wait.test.ts`
- `packages/board/server/board-panel-state-waits-and-stops.test.ts`
- `packages/board/client/network-wait-panel.test.ts`

## One run per repo: the repo wait

A run started while an earlier run on the same repo is going waits for it before intake, tells its spec issue once which run it waits for, goes on by itself once that run ends or stops, and is stuck as `repo_busy` after 24 hours.

Reached by: `luca-run --spec <n>` while another run on the repo is going; `luca-run --alongside` skips the wait.

Tests:

- `packages/engine/src/core/repo-wait.test.ts`

## Token counts and the run budget

Each ticket's and each run's exact tokens are journaled per model, and a run that uses its whole budget is stuck until the owner says whether to go on: a bare `retry` tops it up by half a budget, and `retry +3M` by the amount named.

Reached by: the run card on the board; `run_budget_tokens` in a repo's `.luca/config.json`.

Tests:

- `packages/engine/src/core/decide-exact-tokens.test.ts`
- `packages/engine/src/core/run-exact-tokens.e2e.test.ts`
- `packages/engine/src/limits/plan-usage-tokens.test.ts`
- `packages/board/server/run-tokens-panel.test.ts`
- `packages/engine/src/core/decide-run-budget.test.ts`
- `packages/engine/src/core/decide-run-budget-top-ups.test.ts`
- `packages/engine/src/limits/run-budget.test.ts`
- `packages/board/server/run-budget-panel.test.ts`
