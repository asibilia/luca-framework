# CI triage POC Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Race two CI-triage pipelines (all-LLM vs System One) on 6 real red PRs and record time, cost, LLM calls, tokens and answers.

**Architecture:** A POC folder `packages/engine/src/ci-triage/` with pure helpers (log trimming, schemas, cost), thin Workers AI clients (Clairic, chat LLM; Clef reuses `jev/clef-client.ts`), a 40-tool catalog where 8 tools are real `gh` calls, and two pipeline functions. A bench script runs both pipelines on `cases.json` and writes results.

**Tech Stack:** Bun, TypeScript, zod, lodash, `gh` CLI (read-only), Cloudflare Workers AI REST.

**Spec:** `docs/research/ci-triage-poc-design.md`

## Global Constraints

- Read-only on every repo and CI: only `gh pr view`, `gh run view`, `gh api` GETs. Never rerun, cancel, comment, push.
- No commits. No changeset needed until the owner asks to commit.
- Kebab-case files, no classes, zod `safeParse` for every external body, lodash per-function imports, object args. Follow `docs/guides/coding-standards.md` and `AGENTS.md`.
- Credentials: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` from `~/.config/luca/.env` (load with `loadDecisionModelCredentials` in `jev/decision-model-credentials.ts` if it fits; else read the file). Never print the token.
- Models and prices (per M tokens): `@cf/openai/gpt-oss-120b` in $0.35 / out $0.75; `@cf/cloudflare/clef-flash` in $0.038; `@cf/cloudflare/clef` in $0.24; `@cf/cloudflare/clairic` in $0.10; `@cf/cloudflare/clairic-flash` in $0.10.
- Clef-flash context is 24,576 tokens; Clairic 65,536 (oversized input is rejected, not truncated).
- Every new test file goes under a feature in `docs/feature-map/` (coding-standards rule).
- Gate: `bun run lint`, `bunx --bun tsc --noEmit`, and the new test files must pass.

## Review Focus

- A raw job log is ~900 KB (~225k tokens), mostly `(pass)` lines and ANSI codes: trimming must keep `(fail)`, `error:`, `##[error]`, the diff around `expect(`, and the lines just before `exited with code`. Test with the real shapes below.
- A failed run can have the error only in a non-test step (lint file-size, a shell `echo ::error::`): trimming must not depend on bun test output.
- Clairic text answers with `p_null` near 1 must read as `null`, not the `guess`.
- A Workers AI call that fails (4xx/5xx/timeout) must not crash the bench; the run is recorded as `error` with the message.
- A merged PR's head is now green: tools must use the case's `sha`, not the PR's current head.

---

### Task 1: Schemas, cases and log trimming

**Files:**
- Create: `packages/engine/src/ci-triage/triage-schemas.ts`
- Create: `packages/engine/src/ci-triage/cases.json`
- Create: `packages/engine/src/ci-triage/log-trim.ts`
- Test: `packages/engine/src/ci-triage/log-trim.test.ts`
- Modify: a page in `docs/feature-map/` (pick the closest area; add a "CI triage POC (#814)" feature listing the test file)

**Interfaces — Produces:**
- `VerdictSchema = z.enum(['rerun', 'fix_code', 'fix_setup'])`
- `TriageCaseSchema` `{ id: string, repo: string /* owner/name */, pr: number, sha: string, run_id: number, truth: { verdict: Verdict, cause: string } }`; `loadCases(): TriageCase[]`
- `TriageAnswerSchema` `{ verdict: Verdict, cause: string, evidence: string[] }`
- `RunMetricsSchema` `{ pipeline: 'all_llm' | 'system_one', case_id: string, ms: number, llm_calls: number, model_calls: Record<string, number>, input_tokens: number, output_tokens: number, cost_usd: number, answer: TriageAnswer | null, error: string | null }`
- `trimLog({ log: string, max_chars?: number /* default 12000 */ }): string`

Cases (`cases.json`, truth hand-labeled):

| id | repo | pr | sha | run_id | verdict | cause |
|---|---|---|---|---|---|---|
| luca-795 | asibilia/luca-framework | 795 | bcce2f2c | 46031402177 | fix_code | lint file-size check: packages/engine/docs/modules-other.md is 5,008 tokens, limit 5,000 |
| luca-784 | asibilia/luca-framework | 784 | e8efcf57 | 44917823565 | fix_code | feature-map test: a new test file is not listed under a feature in docs/feature-map |
| private-repo-a-101 | example-org/private-repo-a | 101 | 712c4743 | 90000000101 | fix_setup | Mac runner has Bun 1.3.14, .bun-version wants 1.4.3 |
| private-repo-a-102 | example-org/private-repo-a | 102 | b699f687 | 90000000102 | rerun | flaky clock-dependent test in a backfill job; PR only changed .luca/config.json (test later pinned in a follow-up PR) |
| private-repo-b-201 | example-org/private-repo-b | 201 | 71a2eb8b | 90000000201 | fix_setup | Mac runner has Bun 1.3.14, .bun-version pins 1.4.3 |
| private-repo-c-301 | example-org/private-repo-c | 301 | e48c90e6 | 90000000301 | fix_code | no changeset file in .changeset/ for the PR |

Use the full 40-char SHAs (`gh run view <id> -R <repo> --json headSha`).

- [ ] **Step 1: Write failing tests** `log-trim.test.ts`, inputs built inline in the gh `--log-failed` shape (`job\tstep\t2026-11-27T16:11:13.9368705Z text`):
  - `drops (pass) lines and ANSI codes` — 500 `(pass)` lines + one `(fail) foo > bar` → output contains `(fail) foo > bar`, no `(pass)`, no `\u001b[`.
  - `keeps the expect diff around a failure` — `error: expect(received).toMatchObject(expected)` with `-   "inserted": 3,` / `+   "inserted": 0,` lines → both kept.
  - `keeps a lint error with no test output` — the file-size block ending `error: script "lint" exited with code 1` → keeps `modules-other.md: 5,008 tokens (limit 5,000)`.
  - `keeps a shell ::error:: line` — `##[error]Bun is 1.3.14 on this runner, but .bun-version wants 1.4.3.` kept.
  - `caps the size` — 50k lines of distinct errors → `length <= 12000`.
- [ ] **Step 2:** `timeout 120 bun test packages/engine/src/ci-triage/log-trim.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement. Approach: strip the `job\tstep\ttimestamp ` prefix and ANSI codes; drop `(pass)` lines and `##[group]`/`##[endgroup]`; mark lines matching `/\(fail\)|error|##\[error\]|exited with code|expect\(|^\s*[+-] |over the limit|not found|missing/i`; keep each mark with 15 lines before and 10 after (merged windows, `…` between gaps); if still over `max_chars`, keep the last windows first (errors cluster at the end) and cut.
- [ ] **Step 4:** Tests PASS.

### Task 2: Workers AI clients and the tool catalog

**Files:**
- Create: `packages/engine/src/ci-triage/clairic-client.ts`
- Create: `packages/engine/src/ci-triage/workers-llm.ts`
- Create: `packages/engine/src/ci-triage/ci-tools.ts`
- Create: `packages/engine/src/ci-triage/cost.ts`

**Interfaces — Produces:**
- `askClairic({ credentials, model, state, fields, signal }): Promise<{ ok: true, answers: Record<string, unknown /* value, or null when p_null > 0.5 */>, confidence: Record<string, number | null>, input_tokens: number } | { ok: false, error: string }>` — POST `<accounts>/<id>/ai/run/<model>` body `{ model: shortName, state, fields }`; read `result.answers[k].value`, `.p_null`, `.confidence`, `result.usage.input_tokens`. Reuse `clefUrl` from `jev/clef-client.ts` and the token-hiding approach.
- `chat({ credentials, model, messages, tools?, signal }): Promise<{ ok: true, message: { content: string | null, tool_calls: { id, name, arguments: Record<string, unknown> }[] }, input_tokens: number, output_tokens: number } | { ok: false, error: string }>` — OpenAI-style body `{ messages, tools }` to Workers AI; read `result.choices[0].message` (or `result.response` / `result.tool_calls` for older shapes) and `result.usage.prompt_tokens/completion_tokens`. Probe the real shape once with curl before writing the schema.
- Clef: reuse `createClefClient` from `jev/clef-client.ts` as is. It does not return usage; estimate Clef input tokens as `ceil(JSON.stringify({state, questions}).length / 4)` and say so in results.
- `CiTool = { name: string, description: string, parameters: JSONSchema object, real: boolean, run: (args: Record<string, unknown>) => Promise<string> }`; `CI_TOOLS: CiTool[]` (exactly 40).
- `costUsd({ model, input_tokens, output_tokens }): number` from the price table in Global Constraints.

Real tools (all read-only `gh` via `Bun.$`, output capped at 20k chars, errors returned as text not thrown):
`get_pr(repo, pr)`, `list_pr_files(repo, pr)`, `list_check_runs(repo, sha)`, `list_failed_jobs(repo, run_id)` (job id, name, failed step names), `get_job_log(repo, run_id, job_name)` (returns **trimmed** log via `trimLog`; `gh run view <run_id> --log-failed` filtered to that job), `get_test_history(repo, test_name, branch)` (last 10 runs of the same workflow on the base branch with conclusions), `list_run_attempts(repo, run_id)`, `list_pr_changesets(repo, pr)` (PR files under `.changeset/`).
Decoys (32, `real: false`, return `"not available in this POC"`): deploys (list_deploys, get_deploy, rollback_deploy…), issues (search_issues, get_issue, create_issue…), observability (query_logs, get_sentry_issue, get_metrics…), repo (search_code, get_file, list_branches, get_commit, blame…), people (get_codeowners, get_oncall…), release (list_releases…), misc. Each gets a realistic description and parameters so picking is a real choice.

- [ ] **Step 1:** curl-probe `gpt-oss-120b` with one tool to learn the reply shape; note it in a comment.
- [ ] **Step 2:** Implement the four files. `bunx --bun tsc --noEmit` → clean.
- [ ] **Step 3:** Smoke: a 10-line Bun snippet calls `get_job_log` on `private-repo-b-201` and `askClairic` with one field → prints sane output.

### Task 3: The two pipelines and the bench

**Files:**
- Create: `packages/engine/src/ci-triage/all-llm-triage.ts`
- Create: `packages/engine/src/ci-triage/system-one-triage.ts`
- Create: `packages/engine/src/ci-triage/answer-prompt.ts`
- Create: `scripts/ci-triage-bench.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `runAllLlm({ credentials, kase }): Promise<RunMetrics>`, `runSystemOne({ credentials, kase, clef_model? /* default '@cf/cloudflare/clef-flash' */ }): Promise<RunMetrics>`.

The question (both pipelines, built from the case): `CI is red on <repo> PR #<pr> at commit <sha> (run <run_id>). Why did it fail, and should I rerun it, fix the code, or fix the CI setup?`

`answer-prompt.ts`: one system prompt shared by both: defines the three verdicts (`rerun` = flaky or a one-off infra blip unrelated to the change; `fix_code` = the change or repo content must change, incl. missing changeset or lint; `fix_setup` = runner, toolchain, secrets or CI config outside the PR must change) and demands JSON `{ verdict, cause, evidence[] }`. Parse with `TriageAnswerSchema.safeParse` after extracting the first `{…}` block.

All-LLM: loop up to 8 turns: `chat` with all 40 tools; run each requested tool (real or decoy) and append results; stop when the model answers with no tool calls. Count every chat call.

System One:
1. Clef (`clef_model`): state = the question; one `noul` per tool, `"Would calling <name> (<description>) help answer this?"`; keep tools with p ≥ 0.5, top 10 by p; always record which were picked.
2. Clairic: state = the question; fields = the union of the picked real tools' parameters (`repo` text, `pr` number, `sha` text, `run_id` number, `branch` text default instruction "the PR's base branch, usually main", `test_name` text, `job_name` text). Calls needing values only known after another tool (`job_name`, `test_name`) run in a second wave fed by `list_failed_jobs` / log fields — plain code, no LLM.
3. Run picked real tools in parallel (`Promise.all`); decoys return their stub.
4. Clairic reads each job log (the `get_job_log` output) into: `failing_step` text, `failing_test` text, `error_message` text, `file_line` text, `expected` text, `actual` text, `looks_flaky` boolean ("the failure does not look caused by the code change: timing, clock, network, random"), `setup_problem` boolean ("the runner, toolchain or CI config is wrong, not the code"), `summary` text (one line). Check the Clairic boolean field type exists; if not, use `type: "enum"` or Clef `noul`.
5. One `chat` call (no tools): question + PR title + changed files + check list + the typed fields per job + test history → answer.

`scripts/ci-triage-bench.ts`: args `--case <id>` (repeatable; default all), `--runs <n>` (default 1). Runs both pipelines per case sequentially (not in parallel, so timings are clean). Writes `docs/research/ci-triage-poc-results.json` (all RunMetrics + picked tools + Clairic fields) and prints a markdown table: case, pipeline, verdict, verdict right?, ms, LLM calls, tokens in/out, cost. Verdict right = `answer.verdict === truth.verdict`. Cause scoring is done by hand afterwards.

- [ ] **Step 1:** Implement the four files; `bunx --bun tsc --noEmit` clean.
- [ ] **Step 2:** `bun scripts/ci-triage-bench.ts --case private-repo-b-201` → both pipelines finish with an answer.
- [ ] **Step 3:** Full run `bun scripts/ci-triage-bench.ts --runs 2` → table printed, JSON written.
- [ ] **Step 4:** `bun run lint`, `bunx --bun tsc --noEmit`, `timeout 120 bun test packages/engine/src/ci-triage` → all pass. Do not commit.
