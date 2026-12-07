# The board and the command line

How a user sees and starts runs, the `luca` commands, the publish package, the engine's docs, and the repo's own tooling.

## The board: seeing a run

The engine sends its journal to the Paseo board, which shows the run's tickets, stages, current step, and chat rows, and rebuilds each run from its journal after a reload. The board also follows every run's journal on disk, its own runs included, so a run resumed with `luca-run --resume` shows live; a run it marked ended comes back when it gets a live engine and new records. A run it didn't start shows in every checkout of its repo.

Reached by: the "Luca board" tab in Paseo.

Tests:

- `packages/board/server/journal-follow.test.ts`
- `packages/board/server/run-comeback.test.ts`
- `packages/board/server/journal-rebuild-worktrees.test.ts`
- `packages/engine/src/board/board-sync.test.ts`
- `packages/engine/src/board/board-sync.e2e.test.ts`
- `packages/engine/src/board/paseo-board-link.test.ts`
- `packages/board/server/board-server.test.ts`
- `packages/board/server/engine-event-protocol.test.ts`
- `packages/board/server/journal-rebuild.test.ts`
- `packages/board/server/journal-rebuild-resend.test.ts`
- `packages/board/server/journal-rebuild-not-started.test.ts`
- `packages/board/server/two-runs-at-once.test.ts`
- `packages/board/server/board-panel-state.test.ts`
- `packages/board/server/board-panel-state-usage.test.ts`
- `packages/board/server/board-panel-state-waits-and-stops.test.ts`
- `packages/board/server/board-panel-state-fix-loops.test.ts`
- `packages/board/server/board-panel-state-final-review.test.ts`
- `packages/board/server/board-panel-state-run-branch.test.ts`
- `packages/board/server/board-panel-state-agent-messages.test.ts`
- `packages/board/server/ticket-stages-panel.test.ts`
- `packages/board/server/ticket-stages-panel-reviewing-and-joining.test.ts`
- `packages/board/server/ticket-stages-panel-stuck.test.ts`
- `packages/board/server/ticket-stages-panel-final-review.test.ts`
- `packages/board/server/ticket-stages-panel-old-journals.test.ts`
- `packages/board/server/current-step-panel.test.ts`
- `packages/board/server/current-step-panel-finished-steps.test.ts`
- `packages/board/server/current-step-text.test.ts`
- `packages/board/server/run-tabs-fold.test.ts`
- `packages/board/client/one-line-panel.test.ts`
- `packages/board/client/model-line-panel.test.ts`
- `packages/board/client/wait-line-panel.test.ts`
- `packages/board/client/status-bar-panel.test.ts`
- `packages/board/client/slot-wait-panel.test.ts`
- `packages/board/client/board-look.test.ts`
- `packages/board/client/agy-board-ui.e2e.test.ts`

## The board: the live file

While a run goes, the engine keeps `live.json` in the run folder, never journaled: what each agent in a turn is doing now, its tokens so far, its activity for each of the last 30 seconds, the first plan-usage reading, any check waiting for a prepare slot or a test slot, and the run's last 50 actions across tickets. The board reads it for every run it shows, so each card says who is working and on what, or what its check waits for, and its tokens count up; a folded "live feed" section at the bottom of the panel shows the actions, one line each. A busy card also has a heartbeat of 20 bars from that activity: green while working, a flat muted line when nothing happens, none on a done, skipped, stuck or blocked card. Each agent's entry lists its helpers (model, latest action and its time, and whether it's done): each running helper gets its own line under the card's step dots, with a blue left edge, the status bar counts running helpers in Haiku's colour, and helper actions go in the live feed. The launcher turns on the SDK's partial messages so streamed chunks count as activity; the journal is the same with them on. A run whose engine is gone, for a run started from the command line too (the plugin's process check only labels those, and never restarts them), or whose live file is more than 60 seconds old, reads "engine not running · last sign of life 3m 40s ago" or "no sign of life for 1m 10s" on its busy cards, with a flat red heartbeat and stopped timers.

Reached by: a busy card on the "Luca board" tab, for a run started from Paseo or from the command line, and the "live feed" section at the bottom of the panel.

Tests:

- `packages/engine/src/agents/claude-launcher-progress.test.ts`
- `packages/engine/src/core/run-live-file.e2e.test.ts`
- `packages/engine/src/core/live-file.test.ts`
- `packages/engine/src/core/live-file-helpers.test.ts`
- `packages/engine/src/core/run-slot-waits.e2e.test.ts`
- `packages/engine/src/cli/run-modes.e2e.test.ts`
- `packages/board/server/live-file-engine.test.ts`
- `packages/board/client/live-card-panel.test.ts`
- `packages/board/client/live-feed-panel.test.ts`
- `packages/board/client/engine-gone-panel.test.ts`
- `packages/board/client/helper-lines-panel.test.ts`
- `packages/board/client/live-line.test.ts`

## The board: starting a run from Paseo

The board starts the engine as a detached process, and `/luca-run resume <run id>` picks a run back up, with the repo's `.env` and `bunfig.toml` kept out of the engine.

Reached by: `/luca-run <spec>` and `/luca-run resume <run id>` in a Paseo chat.

Tests:

- `packages/board/server/run-start.test.ts`
- `packages/board/server/run-resume.test.ts`
- `packages/board/server/spawn-detached.test.ts`
- `packages/board/server/engine-launch-isolation.test.ts`
- `packages/engine/src/cli/engine-bunfig.test.ts`
- `packages/board/server/agy-board-run.e2e.test.ts`

## Running from the command line, and Luca's version

`luca-run` runs a spec, resumes a run, lists unfinished runs, or runs the practice demo, and each run records the Luca version it started and resumed on. A resume refuses to start a second engine on a run that already has a live one, or when it can't list the processes to check.

Reached by: `luca-run --spec <n>`, `--resume <run id>`, `--unfinished`, and `--demo`.

Tests:

- `packages/engine/src/cli/run-args.test.ts`
- `packages/engine/src/cli/resume-live-engine.test.ts`
- `packages/engine/src/cli/live-runs.test.ts`
- `packages/engine/src/cli/run-modes.test.ts`
- `packages/engine/src/cli/run-modes-provider.test.ts`
- `packages/engine/src/cli/run-modes.e2e.test.ts`
- `packages/engine/src/cli/run-modes-spec.e2e.test.ts`
- `packages/engine/src/cli/run-modes-clef.e2e.test.ts`
- `packages/engine/src/cli/run-version.e2e.test.ts`
- `packages/engine/src/config/luca-version.test.ts`
- `packages/engine/src/core/decide-luca-version.test.ts`
- `packages/engine/src/agents/client-tag.test.ts`
- `packages/board/server/luca-version-panel.test.ts`
- `packages/board/server/board-version.test.ts`
- `packages/engine/src/cli/agy-cli-run.e2e.test.ts`
- `packages/engine/src/cli/agy-cli-run-modes.e2e.test.ts`
- `packages/engine/src/core/agy-cross-feature-cli.e2e.test.ts`
- `packages/engine/src/core/agy-workflows-board.e2e.test.ts`

## The luca command: setup, init, doctor and upgrade

`luca setup` gets a repo ready, `luca init` gets a computer ready, `luca doctor` checks both and fixes what is safe, and `luca upgrade` moves to another version of Luca.

Reached by: `luca setup`, `luca init`, `luca doctor [--fix]`, and `luca upgrade`.

Tests:

- `packages/engine/src/cli/luca-command.test.ts`
- `packages/engine/src/cli/setup.test.ts`
- `packages/engine/src/cli/setup-checks.test.ts`
- `packages/engine/src/cli/setup-junit.test.ts`
- `packages/engine/src/cli/init.test.ts`
- `packages/engine/src/cli/doctor.test.ts`
- `packages/engine/src/cli/luca-agents.test.ts`
- `packages/engine/src/doctor/v13-manifest.test.ts`
- `packages/engine/src/cli/upgrade.test.ts`
- `packages/engine/src/cli/upgrade-command.test.ts`
- `packages/engine/src/cli/live-runs.test.ts`

## The luca command: check

`luca check` runs the current repo's `.luca/config.json` checks, the same code as this repo's gate (`gate.yml`), for a repo's git hooks.

Reached by: `luca check [--only <names>] [--skip-slow]`, a repo's `.githooks/pre-push`, and `bun scripts/run-checks.ts`.

Tests:

- `packages/engine/src/cli/check-command.test.ts`
- `packages/engine/src/config/repo-checks.test.ts`
- `packages/engine/src/git/git-local-env.test.ts`

## The publish package

`@alecsibilia/luca` holds no source of its own: at pack time it copies in the engine's source and the board's folder, and its manifest points at them.

Reached by: `bun add -g @alecsibilia/luca`.

Tests:

- `packages/luca/pack.test.ts`

## The engine's docs

The engine's README is a short index of topic pages under `packages/engine/docs/`.

Reached by: reading `packages/engine/README.md`.

Tests:

- `packages/engine/src/docs-links.test.ts`

## Repo tooling

The repo's own scripts, outside the packages. The file size limit fails any file of more than 5,000 tokens (bytes / 4), in the pre-commit hook and in `bun run lint`. The private path check fails any file, a PR's commit message, or its title and body, that holds a private path: a real account's home folder in any form, `$HOME/`, a folder under `~` where people keep their own files, or a computer's name. It shares its matcher with the engine's redaction. `bun run lint:fix` repeats `oxlint --fix` until the findings stop going down, then formats with `oxfmt`.

Reached by: `bun scripts/check-file-size.ts [--staged]`, `bun scripts/check-private-paths.ts [--commits <range>]`, `bun run lint:fix` (`scripts/lint-fix.ts`), the `.githooks/pre-commit` hook (the size limit only), `bun run lint`, the gate (`gate.yml`, commit messages), and `pr-text-check.yml` (title and body).

Tests:

- `scripts/check-file-size.test.ts`
- `scripts/check-file-size.e2e.test.ts`
- `scripts/check-private-paths.test.ts`
- `scripts/lint-fix.test.ts`
