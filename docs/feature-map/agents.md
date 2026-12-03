# Agents

How agents run, what guards them, how they talk to each other, what they remember, and the services they reach.

## Memory and the learner

With memory on, the engine searches MuninnDB at its recall points and hands the results to agents, and a learner at the end of a run proposes memories that plain code routes to a vault and saves.

Reached by: the `muninn` setting in a repo's `.luca/config.json`; the board shows memory on the run.

Tests:

- `packages/engine/src/core/decide-memory.test.ts`
- `packages/engine/src/core/execute-memory.test.ts`
- `packages/engine/src/core/run-memory.e2e.test.ts`
- `packages/engine/src/memory/memory-client.test.ts`
- `packages/engine/src/memory/memory-recall.test.ts`
- `packages/engine/src/memory/memory-routing.test.ts`
- `packages/engine/src/memory/muninn-mcp-client.test.ts`
- `packages/board/server/memory-panel.test.ts`

## The decision model in shadow mode

The engine asks the decision model (Cloudflare's Clef) what it would choose and journals its answer, but acts on a fixed choice, and turns it off for the run without working credentials.

Reached by: credentials in `~/.config/luca/.env`; every run asks, and the board shows it in the chat.

Tests:

- `packages/engine/src/jev/clef-client.test.ts`
- `packages/engine/src/jev/decision-model-credentials.test.ts`
- `packages/engine/src/jev/jev-schemas.test.ts`
- `packages/engine/src/jev/jev-jobs.test.ts`
- `packages/engine/src/jev/jev-jobs-provider.test.ts`
- `packages/engine/src/jev/jev-jobs-limits.test.ts`
- `packages/engine/src/jev/jev-jobs-effort.test.ts`
- `packages/engine/src/jev/jev-shadow.test.ts`
- `packages/engine/src/jev/jev-shadow.e2e.test.ts`
- `packages/engine/src/jev/jev-shadow-findings.e2e.test.ts`
- `packages/board/server/decision-model-panel.test.ts`

## CI triage (#814)

`luca ci-triage` answers "CI is red on PR #N: why, and rerun or fix?", read-only. Plain code gathers the evidence with read-only `gh`, Clairic reads each failed job's log into facts, and plain code computes signals (does the failure touch the change, setup and transient log lines, history). Clef answers one three-way question (rerun / fix_code / fix_setup), and the answer is two-step: rerun or fix when the larger of `p_rerun` and `p_fix` (fix_code + fix_setup) is at or above the cutoff (default 0.74), else "not sure, ask a human" with Clef's probabilities and the facts and no LLM call; a fix gets a code-or-setup hint, never a decision. One LLM call writes the cause and evidence and can't change the decision.

The bench (`scripts/ci-triage-bench/`, a dev script that isn't in the package) races it, as `system_one_v3`, against the pipelines of rounds 1 and 2 (one LLM with every tool; Clef picking tools; v2, where one LLM decides from the same facts and signals) on hand-labeled tuning and holdout cases, and scores v3 on its two-step decision, with its three-way verdict and hint accuracy beside it.

Reached by: `luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model <id>] [--json]`, with credentials in `~/.config/luca/.env`; and `bun scripts/ci-triage-bench/bench.ts [--cases-file <path>] [--set <label>] [--case <id>] [--pipeline <name>] [--runs <n>] [--out <path>]`.

Tests:

- `packages/engine/src/ci-triage/log-trim.test.ts`
- `packages/engine/src/ci-triage/failure-signals.test.ts`
- `packages/engine/src/ci-triage/two-step-decide.test.ts`
- `packages/engine/src/ci-triage/triage-facts.test.ts`
- `packages/engine/src/ci-triage/triage-log.test.ts`
- `packages/engine/src/ci-triage/triage-outcome.test.ts`
- `packages/engine/src/ci-triage/triage-report.test.ts`
- `packages/engine/src/cli/ci-triage-command.test.ts`
- `packages/engine/src/cli/ci-triage-log-command.test.ts`
- `packages/engine/src/cli/ci-triage-output.test.ts`
- `scripts/ci-triage-bench/bench-scoring.test.ts`

## Model routing and its score

Each role has a model floor: the decision model's model pick takes effect for a role whose floor is below Opus, when it is sure enough, and every other agent, reviewers and lenses always, runs Opus. `luca models` reads this repo's run journals and scores each routed role per model and effort from the ticket review's findings, beside fix rounds, stuck tickets and tokens, against the tickets where the decision model picked that model in shadow mode, comparing only tickets whose ticket review ran at the same effort (an agent with no effort, from before #659, counts as `high`). Its "Clef's effort picks (shadow mode)" section, per writer role, compares the tickets where the decision model's first `agent_effort` answer with a confidence, at any confidence, wanted more effort than the agent ran at against the rest, with a verdict of "Clef spots hard tickets", "no sign yet" or "not enough data", then the same two sides by Clef's confidence: below 0.3, 0.3 to 0.5, and 0.5 and up. A role whose every counted ticket that has a model reason ran Opus because of its floor shows only its Opus lines, and says no cheaper model was ever tried and that `models.floors` would let it.

With `models.trial_share` above 0 (it defaults to 0), a model trial runs a share of the writer launches Clef would move to a cheaper model, but isn't sure enough about, on Clef's pick (the trial group, `model_reason: trial`), chosen by a hash of the run, ticket and role, against the rest that stay on Opus (the control group); each `agent_started` names its `trial_group`, and `luca models` counts each model's trial tickets and compares them with its control tickets. Each writer role's section also splits its trial against control tickets by the confidence of Clef's first `agent_model` answer, pooled over every model and effort, one block per decision model and review effort, with a verdict per band and a suggested bar (#725). The board marks a trial launch's Clef line ` (trial)`.

`luca models` ends with a calibration section (#723): per decision model, for Clef's `ticket_order`, `failure_kind` and `finding_severity` answers, how many fall in each confidence band (below 0.3, 0.3 to 0.5, 0.5 to 0.7, 0.7 to 0.9, 0.9 and up) and how many match a reference from the journal, with a suggested bar per job that it only prints, never acts on.

Reached by: the `models` block (`floors`, `confidence_bar`, `trial_share`) in a repo's `.luca/config.json`; each `agent_started` record names the model and why; `luca models` in a repo.

Tests:

- `packages/engine/src/agents/provider.test.ts`
- `packages/engine/src/core/agent-turn-provider.test.ts`
- `packages/engine/src/jev/model-pick.test.ts`
- `packages/engine/src/jev/jev-model-pick.e2e.test.ts`
- `packages/engine/src/jev/jev-model-trial.e2e.test.ts`
- `packages/engine/src/models/model-score-trial.test.ts`
- `packages/engine/src/models/model-score-trial-confidence.test.ts`
- `packages/board/client/model-line-trial-panel.test.ts`
- `packages/engine/src/jev/jev-model-safety.e2e.test.ts`
- `packages/engine/src/jev/decision-model-glossary.test.ts`
- `packages/engine/src/models/model-score.test.ts`
- `packages/engine/src/models/model-score-gemini.test.ts`
- `packages/engine/src/models/model-score-verdicts.test.ts`
- `packages/engine/src/models/model-score-effort.test.ts`
- `packages/engine/src/models/model-score-effort-picks.test.ts`
- `packages/engine/src/models/calibration.test.ts`
- `packages/engine/src/cli/luca-command.test.ts`
- `packages/engine/src/agents/agy-provider-config.e2e.test.ts`
- `packages/engine/src/core/agy-core-threading.e2e.test.ts`
- `packages/engine/src/core/agy-cross-feature.e2e.test.ts`
- `packages/engine/src/jev/agy-model-routing.e2e.test.ts`

## Agent messages and run notes

Agents send each other one-way messages, even across tickets that build at the same time, and hand run notes on to later agents. Agents on the `agy` provider have no messaging yet: their launcher warns once and launches them without `send_message` or message delivery.

Reached by: the `send_message` tool in an agent's session.

Tests:

- `packages/engine/src/messages/agent-messages.test.ts`
- `packages/engine/src/messages/agent-messaging.test.ts`
- `packages/engine/src/core/run-many-tickets-messages.e2e.test.ts`

## Guards

The guard blocks an agent's action when its role does not allow it, runs each role in an OS sandbox, and checks the worktree after every turn.

Reached by: every agent turn; the board shows outside changes to the shared `.git`.

Tests:

- `packages/engine/src/guards/role-rules.test.ts`
- `packages/engine/src/guards/role-rules-bash.test.ts`
- `packages/engine/src/guards/role-rules-check-commands.test.ts`
- `packages/engine/src/guards/role-rules-permissions.test.ts`
- `packages/engine/src/guards/sandbox-settings.test.ts`
- `packages/engine/src/agents/agy-tool-rules.test.ts`
- `packages/engine/src/agents/agy-tool-rules-run-command.test.ts`
- `packages/engine/src/agents/agy-tool-rules-dispatch.test.ts`
- `packages/engine/src/agents/launch-paths.test.ts`
- `packages/engine/src/guards/worktree-state.test.ts`
- `packages/engine/src/guards/shared-git-filters.test.ts`
- `packages/engine/src/core/agent-guards.e2e.test.ts`
- `packages/engine/src/core/agent-guards-git-state.e2e.test.ts`
- `packages/engine/src/core/agent-guards-refs.e2e.test.ts`
- `packages/engine/src/core/agent-guards-own-runs.e2e.test.ts`
- `packages/board/server/shared-git-panel.test.ts`
- `packages/engine/src/agents/agy-hook.e2e.test.ts`
- `packages/engine/src/agents/agy-tool-rules.e2e.test.ts`
- `packages/engine/src/agents/agy-tool-rules-boundaries.e2e.test.ts`

## Agents and their launcher

Each role runs as one Claude Agent SDK session with its own instructions and a structured result, and the engine closes the session when its step ends. Each role runs at its own effort, whatever its model: the test-writer and the implementer on tickets, and the learner, at medium; the ticket reviewer, the five lenses and the final review's fixers at xhigh; a follow-up at its session's effort. A fix round whose session is gone goes to a fresh agent, with the fix message, and counts as no engine failure. A turn interrupted for running past its time limit has its session journaled as closed, so the next try is a fresh agent with the failed-try message, never a follow-up. Any agent may start up to 3 read-only Haiku helpers (`searcher`), at effort low, to search the repo; their tokens count toward the run budget.

A repo can set the test-writer's, the implementer's and the learner's effort under `models.effort`; a setting for any other role is refused, and a resumed run keeps the effort settings it started with.

Reached by: every agent turn of a real run; the `models.effort` block in a repo's `.luca/config.json`; scripted stand-in agents run the end-to-end tests.

Tests:

- `packages/engine/src/agents/agy-launcher.test.ts`
- `packages/engine/src/agents/agy-launcher-lifecycle.test.ts`
- `packages/engine/src/agents/agy-launcher-edges.test.ts`
- `packages/engine/src/agents/agy-stream-progress.test.ts`
- `packages/engine/src/agents/agy-stream-result.test.ts`
- `packages/engine/src/agents/agy-stream-edges.test.ts`
- `packages/engine/src/agents/agy-stream-quota.test.ts`
- `packages/engine/src/agents/agy-hook.test.ts`
- `packages/engine/src/agents/agy-hook-turns.test.ts`
- `packages/engine/src/agents/provider-launcher.test.ts`
- `packages/engine/src/agents/claude-launcher.test.ts`
- `packages/engine/src/agents/claude-launcher-options.test.ts`
- `packages/engine/src/agents/claude-launcher-searchers.test.ts`
- `packages/engine/src/agents/helpers-glossary.test.ts`
- `packages/engine/src/agents/claude-launcher-follow-ups.test.ts`
- `packages/engine/src/agents/claude-launcher-messages.test.ts`
- `packages/engine/src/agents/claude-launcher-result.test.ts`
- `packages/engine/src/agents/claude-launcher-stops.test.ts`
- `packages/engine/src/agents/role-instructions.test.ts`
- `packages/engine/src/agents/role-instructions-provider.test.ts`
- `packages/engine/src/agents/role-instructions-other-role.test.ts`
- `packages/engine/src/agents/role-instructions-rules-and-sandbox.test.ts`
- `packages/engine/src/agents/story-writer-instructions.test.ts`
- `packages/engine/src/agents/role-results.test.ts`
- `packages/engine/src/agents/scripted-launcher.test.ts`
- `packages/engine/src/core/run-effort.e2e.test.ts`
- `packages/engine/src/core/run-session-close.e2e.test.ts`
- `packages/engine/src/core/run-session-close-interruptions.e2e.test.ts`
- `packages/engine/src/core/run-session-close-ticket-ends.e2e.test.ts`
- `packages/engine/src/core/run-session-gone.e2e.test.ts`
- `packages/engine/src/core/run-session-timeout.e2e.test.ts`
- `packages/engine/src/agents/agy-launcher.e2e.test.ts`
- `packages/engine/src/agents/agy-launcher-lifecycle.e2e.test.ts`
- `packages/engine/src/agents/agy-role-instructions.e2e.test.ts`
- `packages/engine/src/core/agy-cross-feature-runtime.e2e.test.ts`

## The GitHub tracker

The tracker reads specs and tickets, adds and removes labels, opens PRs, and posts each engine comment once, even when a step is redone after a crash. A `gh` call that fails transiently (a timeout, a cut-off reply, a 5xx) is retried with backoff; writes check whether the first try landed before trying again. Every comment, PR title and body, and shared PR story goes through `redactPrivatePaths` first, which turns the path shapes it knows (home, temp and state folders, the computer's name) into tokens such as `[home]`. It can't reach text an agent posts itself with `gh`, or files agents commit.

Reached by: every real run, through the `gh` CLI.

Tests:

- `packages/engine/src/tracker/github-tracker.test.ts`
- `packages/engine/src/tracker/github-tracker-retry.test.ts`
- `packages/engine/src/tracker/in-memory-tracker.test.ts`
- `packages/engine/src/tracker/post-comment-once.test.ts`
- `packages/engine/src/tracker/redact-private-paths.test.ts`
- `packages/engine/src/tracker/redact-private-paths-shapes.test.ts`
- `packages/engine/src/tracker/github-tracker-redaction.test.ts`
