# CI triage POC: design (#814)

## Why

Rebuild Cloudflare's "System One" CI triage demo and see whether its numbers
hold on our own red PRs. If they do, `/luca-watch`, `/luca-unstick` and
`/luca-pr-address` can ask "CI is red on PR #N: why, and rerun or fix?" cheaply.

## Goals

- Two pipelines answering the same question on the same PRs:
  - **All-LLM:** one model, all ~40 tool schemas each turn, reads raw logs, loops until it answers.
  - **System One:** Clef-flash picks the tools, Clairic fills their inputs, code runs them in parallel, Clairic reads each failed log into typed fields, one LLM call answers.
- Record per run: wall time, LLM calls, tokens, cost, verdict, cause.
- Post the results on #814.

## Non-goals

- No `luca` command, no skill wiring yet. That is the follow-up if this wins.
- No reruns, no CI changes, no pushes. Read-only `gh` only.
- Not production code: minimal tests, POC folder.

## Decisions (owner, 2026-12-01)

- **Where:** a Bun module in `packages/engine` (not a Worker + Durable Object). Reuses `jev/clef-client.ts`, runs on the Mac with the owner's `gh` login.
- **LLM:** a Workers AI model, same Cloudflare token. My pick: `@cf/openai/gpt-oss-120b` (function calling, 128k context, $0.35/M in, $0.75/M out).
- **Verdicts:** three: `rerun` (flaky / infra blip), `fix_code` (real bug, missing changeset…), `fix_setup` (runner, toolchain, secrets).
- **Cases:** the 8 red runs found in owned repos, plus a read-only hunt for flaky runs (failed, then passed on a rerun of the same commit).

## Approaches considered

- Bun module in engine (picked): no deploy, local `gh`, easy for skills to call later.
- Worker + Durable Object: matches the demo, but needs a deploy and a GitHub token on Cloudflare.

## Design (my calls, open to change)

> **Layout now:** this was the POC's first layout. What ships (`luca ci-triage`, the two-step answer) is in `packages/engine/src/ci-triage/` (see `packages/engine/docs/ci-triage.md`); the race (the all-LLM and System One pipelines, the decoy tools, the cases, and the bench) moved to `scripts/ci-triage-bench/`.

Folder `packages/engine/src/ci-triage/`:

- `triage-schemas.ts`: zod for the case file, tool calls, the final answer `{ verdict, cause, evidence }`, and run metrics.
- `ci-tools.ts`: a 40-tool catalog. About 8 are real, backed by `gh` (get PR, list checks, failed jobs, job log, run attempts, test history on the base branch, PR files, changesets). The rest are real-looking decoys (deploys, issues, Sentry, etc.) that return "not available", so the picking problem is the same size as the demo's.
- `log-trim.ts`: strips ANSI codes and timestamps, drops passing-test lines, keeps windows around errors, caps the size. Both pipelines get the same trimmed log, so the comparison is fair. (Untrimmed bun logs are huge; most lines are `(pass)`.)
- `clairic-client.ts`: Workers AI call for Clairic, same shape and no-throw rules as the Clef client.
- `workers-llm.ts`: chat + tool calls for gpt-oss-120b; returns usage for cost.
- `all-llm-triage.ts` and `system-one-triage.ts`: the two pipelines.
- `scripts/ci-triage-bench.ts`: runs both on every case, writes raw JSON to the temp folder and prints a markdown table; the summary is `docs/research/ci-triage-poc-results.md`.

Typed log fields (Clairic): failing step, failing test, error message, file:line, expected, actual, looks flaky (boolean), setup/runner problem (boolean), one-line summary.

Scoring: I label each case by hand (right verdict, right cause). Per run: verdict right yes/no; cause right / partly / wrong, judged by me against the label.

## Left to the builder

Exact tool names and decoy list, trim window sizes, prompts.
