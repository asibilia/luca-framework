# @luca/engine: CI triage

`luca ci-triage` (#814) says why a pull request's CI is red, and whether to
**rerun** it or **fix** it. It only reads GitHub: it never reruns a job,
comments, or labels.

```
luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model <id>] [--json]
luca ci-triage outcome <run-id> <rerun-passed | rerun-failed | fixed | unknown> [--repo owner/repo] [--note <text>]
luca ci-triage report [--json] [--no-detect]
```

Without `--run`, it triages the newest failed workflow run on the PR's head
commit. With `--run`, it triages that run at its latest attempt, but only
when the run belongs to the PR: its commit is the PR's head, or it ran on the
PR's head branch. Otherwise it says so and exits 1. When CI is not red, it
says so and exits 0.

## How it works

The code is in `src/ci-triage/`; the entry is `runCiTriage` in
`ci-triage.ts`. Each module is listed [below](#modules).

1. **Evidence.** Clairic fills the tool inputs (repo, PR, commit, run) from
   the question. Then plain code runs every read-only `gh` tool in parallel
   (`gh-tools.ts`, `triage-evidence.ts`): the PR, its changed files (the
   commit's, for a push run), the changesets, the attempt's failed jobs and
   their log, the run's attempts up to this one, and the workflow's history
   on the base branch before this run. No later attempt is read, so a run
   that was rerun green doesn't give its answer away.
2. **Clairic facts.** Each failed job's log is trimmed to the lines around
   its errors (`log-trim.ts`), and Clairic reads it into facts: the failing
   step and test, the error message, file and line, expected and actual,
   and a one-line summary. At most 5 failed jobs are read
   (`MAX_FAILED_JOBS_READ` in `triage-facts.ts`, one Clairic call each); the
   facts and the answer's evidence name the jobs that were skipped.
3. **Code signals.** Plain code computes signals from the logs, the facts
   and the changed files (`failure-signals.ts`): whether the failure touches
   the change, whether only config changed, setup-like and transient-like
   log lines, and the history.
4. **Clef's two-step decision.** Clef is asked one three-way `choice`
   question, rerun / fix_code / fix_setup, over the facts and signals
   (`clef-verdict.ts`; its wording is the one round 3 checked on a holdout,
   so leave it as it is). `two-step-decide.ts` turns its probabilities into
   the answer:
   - **Step 1, rerun or fix?** `p_fix` is `fix_code` + `fix_setup` (a
     missing one is 0). When the larger of `p_rerun` and `p_fix` is at or
     above the **cutoff**, that is the decision. A tie, or nothing at the
     cutoff, is **not sure**.
   - **Step 2, code or setup?** Only for a fix: a **hint**, never a
     decision. It is whichever of `fix_code` and `fix_setup` has the larger
     share of `p_fix`, with that share. On round 3's holdout Clef often put
     a broken workflow file under "setup", so read the hint as a lead.
5. **The writer.** For rerun and fix, one `gpt-oss-120b` call (strict JSON,
   `{ cause, evidence[] }`) explains the decision. It is told the decision
   and the hint, and its schema has no decision field, so it can't change
   them. If the call fails, the decision stands, with a summary of the
   facts as its cause.

### The cutoff

The default cutoff is **0.74**: the lowest top probability on a case Clef
got right in round 2. With full Clef, rerun vs fix at 0.74 had no confident
wrong answer on the tuning set or on round 3's holdout of fresh red runs.
That holdout had only two flaky runs, so it's a good sign, not proof.
`--cutoff` takes any number in (0, 1].

### Not sure

Below the cutoff, `luca ci-triage` says "Not sure — ask a human", with
Clef's rerun and fix probabilities, its three-way probabilities, a
one-line summary of the facts, the facts, and the signals. No LLM is
called.

### Output

```
Verdict: rerun (Clef 0.97)
Verdict: fix (Clef 0.95) — hint: code 0.88
Not sure — ask a human (rerun 0.48 / fix 0.52)
```

`--json` prints `decision` (`rerun`, `fix` or `not_sure`), `confidence`,
`p_rerun`, `p_fix`, `hint` (`{ kind: 'code' | 'setup', p }` or `null`),
`probabilities` (the three-way ones), `cutoff`, `clef_model`,
`decided_by: 'clef'`, `cause`, `evidence`, `facts`, `signals`, `error`,
`cost_usd`, `ms`, `llm_calls`, and the `run` it triaged.

It exits 0 with an answer (a "not sure" one too) or when CI is not red, 1
when the triage failed or credentials are missing, and 2 on bad arguments.

## The log

Every triage that ran (a red run was found, and the triage answered or
failed) is appended to the **CI triage log**, one JSON line each, so the
cutoff can be tuned from real runs later (#814, #816). It lives at
`~/.local/state/luca/ci-triage/log.jsonl`, beside the run journals; set
`LUCA_CI_TRIAGE_LOG` to a full file path to put it elsewhere. Its folder is
made on the first write. A failed write never changes `luca ci-triage`'s
exit code or stdout (`--json` stays pure JSON): it prints one warning to
stderr.

A **triage** line:

```json
{ "kind": "triage", "timestamp": "2026-12-02T10:00:00.000Z", "repo": "owner/repo", "pr": 12,
  "run_id": 345, "attempt": 1, "head_sha": "<40 hex>", "decision": "fix", "confidence": 0.95,
  "p_rerun": 0.05, "p_fix": 0.95, "hint": { "kind": "code", "p": 0.88 }, "cutoff": 0.74,
  "clef_model": "@cf/cloudflare/clef", "decided_by": "clef", "error": null }
```

A failed triage has `decision`, `confidence`, `p_rerun`, `p_fix`, `hint`
and `decided_by` all `null`, and its `error`.

An **outcome** line says what happened to a triaged run:

```json
{ "kind": "outcome", "timestamp": "…", "repo": "owner/repo", "run_id": 345,
  "outcome": "rerun-passed", "source": "manual", "note": null }
```

| Outcome | Means | So the right call was |
| --- | --- | --- |
| `rerun-passed` | A rerun of the same commit went green. | rerun |
| `rerun-failed` | A rerun of the same commit failed again. | fix |
| `fixed` | A new commit was pushed and its CI went green. | fix |
| `unknown` | Can't tell. Not scored. | — |

Each run's outcome is its latest one, except that a `manual` outcome
always beats an `auto` one. A line that doesn't parse is skipped and
counted; it never stops a read.

### Privacy

The log stays on this computer. Nothing is sent anywhere: no telemetry,
no network writes. GitHub is only read, with `gh` GETs, to find outcomes.

## `luca ci-triage outcome`

Writes down a run's outcome by hand (`source: "manual"`). Without
`--repo`, the repo is the one the log's latest triage of that run names;
if the run isn't in the log, give `--repo owner/repo` (else it exits 1).
`--note` keeps a short reason. Bad arguments print the usage and exit 2.

## `luca ci-triage report`

First it **auto-detects** outcomes, unless `--no-detect`. For each run
whose latest triage answered and that has no outcome yet, it reads GitHub
(read-only) and decides:

1. `repos/{repo}/actions/runs/{run_id}`: if the run's `run_attempt` is
   past the logged attempt, it is completed, and on the same commit, then
   `success` is `rerun-passed` and `failure` is `rerun-failed`.
2. Otherwise, the PR's current head (`gh pr view <pr> --json headRefOid`;
   skipped when `pr` is 0). If it moved off the logged commit, the newest
   completed run of the same workflow (`workflow_id`) on the new head
   decides: `success` is `fixed`.
3. Anything else stays pending, with no line written.

What it finds is appended with `source: "auto"`, so it isn't fetched
again. The classification is pure (`classifyOutcome`); the `gh` calls are
a thin layer around it. A note on what it found goes to stderr.

Then it reads the log and shows:

- **Totals**: triage lines, failed triages, runs with an answer (each run
  counts once, by its latest answered triage), how many have an outcome,
  how many are pending, how many are `unknown`, how many are scored, and
  how many lines were skipped.
- **Clef's lean** for each scored run: the larger of `p_rerun` and `p_fix`,
  even for a "not sure" answer, which is the point: it shows what a lower
  cutoff would have done. A tie has no lean and isn't scored. It is right
  when it matches the outcome (rerun for `rerun-passed`, fix for
  `rerun-failed` and `fixed`).
- **Per confidence band** (0.50–0.60, 0.60–0.70, 0.70–0.80, 0.80–0.90,
  0.90–1.00, the top band including 1.0, the lowest also holding anything
  below 0.50): how many, right, wrong, and % right.
- **At the default cutoff** (0.74): how many confident calls, and how many
  of them were wrong.
- **A suggested cutoff**: the lowest two-decimal cutoff strictly above the
  highest wrong lean's confidence, so no confident call would have been
  wrong, and how many scored runs it would decide. When no lean was wrong,
  any cutoff down to the lowest confidence seen works, and that is shown.
  Under 10 scored runs, it warns that the number isn't reliable yet.

`--json` prints the same as one object (`log_path`, `detected`, `totals`,
`bands`, `at_cutoff`, `suggested`). It exits 0, or 2 on bad arguments.

## Cost and time

Everything runs on Workers AI: Clairic, Clef, and the writer. On round 3's
holdout, a triage with full Clef took a median of about 10 s and cost about
$0.002 (`cost.ts` has the prices). `--clef-model @cf/cloudflare/clef-flash`
is a little cheaper, but its probabilities move between runs and it made
the only confident wrong "rerun" answers, so full Clef is the default.

## Credentials

`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in Luca's own env file,
`~/.config/luca/.env` (the same ones as [the decision model](decision-model.md)),
never a repo's `.env`. The token never appears in an error. GitHub is read
with your `gh` login.

## Modules

| Module | What it does |
| --- | --- |
| `src/ci-triage/ci-triage.ts` | The entry, `runCiTriage`: facts, Clef's two-step decision, and the writer, metered and timed. Never throws. Also `factsSummary`, the code-built line for a "not sure" answer, and the Clef models it takes. |
| `src/ci-triage/triage-facts.ts` | Steps 1 to 4 (`collectTriageFacts`): Clairic fills the tool inputs, the evidence, Clairic's facts per failed job, the code signals, and the facts text Clef and the writer read. |
| `src/ci-triage/triage-evidence.ts` | Gathers the evidence in parallel with the read-only `gh` tools (`gatherEvidence`), and splits the failed log by job. |
| `src/ci-triage/gh-tools.ts` | The 8 read-only `gh` tools (`GH_TOOLS`), each with a JSON Schema of its inputs, and `gh` itself. Tools never throw, and never read a later attempt than the one triaged. |
| `src/ci-triage/log-trim.ts` | Cuts a `--log-failed` log down to the lines around its errors (`trimLog`). Pure. |
| `src/ci-triage/failure-signals.ts` | The plain-code signals: touches the change, only config changed, setup and transient log lines, history. Pure. |
| `src/ci-triage/clef-verdict.ts` | Asks Clef the three-way question (rerun / fix_code / fix_setup) over the facts. Its wording is fixed: the cutoff was read off it. |
| `src/ci-triage/two-step-decide.ts` | Clef's probabilities to the two-step answer (`decideTwoStep`): rerun or fix at the cutoff (default 0.74), else not sure, and a fix's code-or-setup hint. Pure. |
| `src/ci-triage/writer-prompt.ts` | The writer's prompt for a decided rerun or fix and its hint, its strict JSON schema (no decision field), and reading its reply. |
| `src/ci-triage/clairic-client.ts` | Clairic on Workers AI: free text into typed fields. Never throws. |
| `src/ci-triage/workers-llm.ts` | A chat model on Workers AI, with tool calls and JSON-schema replies. Never throws. |
| `src/ci-triage/workers-ai-call.ts` | The one Workers AI POST the Clairic and chat clients share. Never throws, and never puts the token in an error. |
| `src/ci-triage/cost.ts` | Workers AI prices, and a meter of one triage's calls, tokens and cost. |
| `src/ci-triage/triage-log.ts` | The CI triage log: its path (`defaultTriageLogPath`), its `triage` and `outcome` lines as Zod schemas, appending (never throws) and reading (bad lines skipped and counted), each run's outcome (`resolveOutcomes`: latest, manual beats auto) and latest answered triage. |
| `src/ci-triage/triage-outcome.ts` | Auto-detect: `classifyOutcome` (pure) over what read-only `gh` fetched, and `detectOutcomes`, which appends what it finds as `auto`. |
| `src/ci-triage/triage-report.ts` | `report`'s numbers (`triageReport`): totals, Clef's lean per band, the count at the cutoff, and the suggested cutoff. Pure. |
| `src/ci-triage/triage-schemas.ts` | The run to triage, Clef's three choices, the two-step answer, and a triage's result, as Zod schemas; and the question Clairic reads. |

The command line is `src/cli/ci-triage-command.ts` (its arguments,
finding the red run, and logging the triage), `src/cli/ci-triage-output.ts`
(what it prints), `src/cli/ci-triage-log-command.ts` (`outcome` and
`report`) and `src/cli/ci-triage-report-output.ts` (the report's text); see
[Modules in `src/cli/`](modules-cli.md).

## The bench

The research behind it, and the other pipelines it raced, are in
`docs/research/ci-triage-poc-*.md` at the repo root. The bench is a dev
script, not part of the package: `bun scripts/ci-triage-bench/bench.ts`.
