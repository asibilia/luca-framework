## CI triage POC: results (#814)

I rebuilt Cloudflare's "System One" CI triage demo and raced it against an all-LLM agent on 6 real red PRs from our repos. Each case ran twice.

**Short version:** System One always answered, cost about a third as much, and used 1 LLM call instead of about 5. It was only a little faster, and it missed the one flaky test because Clef never picked the "which files did this PR change" tool. The all-LLM agent got every verdict right when it answered, but 4 of its 12 runs never gave a usable answer.

### Setup

- **Code:** a Bun module in `packages/engine/src/ci-triage/` (branch `814--ci-triage-poc`, not committed). Bench: `bun scripts/ci-triage-bench/bench.ts --runs 2`.
- **Question:** "CI is red on `<repo>` PR #N at commit `<sha>` (run `<id>`). Why did it fail, and should I rerun it, fix the code, or fix the CI setup?"
- **Verdicts:** `rerun` (flaky, unrelated to the change), `fix_code`, `fix_setup` (runner, toolchain or CI config).
- **Tools:** 40. 8 are real and read-only via `gh`: get_pr, list_pr_files, list_check_runs, list_failed_jobs, get_job_log, get_test_history, list_run_attempts, list_pr_changesets. The other 32 are decoys that return "not available".
- **Logs:** a raw `--log-failed` log is about 900 KB (about 225k tokens), mostly `(pass)` lines. Both pipelines get the same trimmed log (0.5k to 12k chars) built around the error lines.
- **All-LLM:** `@cf/openai/gpt-oss-120b` with all 40 tool schemas each turn, up to 8 turns.
- **System One:**
  1. `clef-flash` scores each of the 40 tools (one `noul` each) and keeps the top 10 with p ≥ 0.5.
  2. Clairic fills the tool inputs (repo, sha, run_id…) from the question.
  3. Plain code runs the picked tools in parallel.
  4. Clairic reads each failed job's log into 9 typed fields.
  5. One gpt-oss-120b call writes the answer.
- **Scoring:** truth labeled by hand. The verdict is checked by code; the cause was judged by hand.

### Cases

| Case | What really happened | Right verdict |
|---|---|---|
| luca-framework #795 | lint file-size check: a doc is 5,008 tokens, limit 5,000 | fix_code |
| luca-framework #784 | a new test file is not in the feature map, and the private-paths lint failed | fix_code |
| private-repo-a #101 | Mac runner has Bun 1.3.14, `.bun-version` wants 1.4.3 | fix_setup |
| private-repo-a #102 | a clock-based test failed; the PR only changed `.luca/config.json` (test pinned later in a follow-up PR) | rerun |
| private-repo-b #201 | same Bun mismatch on the Mac runner | fix_setup |
| private-repo-c #301 | the changeset is missing its `db-reset` token | fix_code |

### Results (12 runs per pipeline)

| | All-LLM | System One (clef-flash) | Cloudflare demo (all-LLM → System One) |
|---|---|---|---|
| Gave an answer | 8 / 12 | **12 / 12** | – |
| Verdict right | 8 / 12 (8 / 8 answered) | 10 / 12 | – |
| Cause right | 8 right | 8 right, 4 partly | – |
| Avg time | 26.7 s | 22.9 s | 25.4 s → 8.1 s |
| LLM calls | 5.3 | **1** | 6 → 1 |
| LLM tokens | 17.9k | **~1.0k** | 39k → 1.9k |
| All model tokens (incl. Clef + Clairic) | 17.9k | 21.2k | – |
| Avg cost | $0.0066 | **$0.0024** | $0.023 → $0.0064 |

Per case:

| Case | All-LLM | System One |
|---|---|---|
| luca #795 | ✅ ✅ | ✅ ✅ |
| luca #784 | ✅, then ❌ broken JSON | ✅ ✅ verdict; cause partly wrong (it made up "returns null instead of []") |
| private-repo-a #101 | ✅ ✅ | ✅ ✅ |
| private-repo-a #102 (flaky) | ❌ ❌ no answer after 8 turns | ❌ ❌ said `fix_code` |
| private-repo-b #201 | ✅, then ❌ no answer after 8 turns | ✅ ✅ |
| private-repo-c #301 | ✅ ✅ | ✅ ✅ |

I also ran System One once with **full Clef** instead of clef-flash. It got 5 of 6 right, with the same miss on private-repo-a #102, at $0.0027 average. It picked exactly the 4 core tools every time, with no decoys. Clef-flash sometimes added `get_commit`, and at times `rerun_failed_jobs`.

### Where Clef and Clairic helped

- **Always an answer, at a fixed cost.** System One can't loop: it is one tool wave and one LLM call. The all-LLM agent's failures were all loops or malformed JSON.
- **Clairic pulled exact facts out of logs**: the failing test name, file:line, the error message, and expected vs actual (`1.4.3` vs `1.3.14`, the lint numbers). The final LLM only read about 1k tokens of typed fields.
- **Clairic filled tool inputs perfectly** from the question (repo, sha, run_id) in every run.
- **Full Clef picked tools cleanly.** It never picked a decoy.

### Where they failed

- **Clef dropped the tool that decides "flaky or not".** Clef never picked `get_pr` or `list_pr_files` (scores under 0.2), so System One never saw that private-repo-a #102 only touched a config file. Without that, a failing assert looks like a real bug. Clef answers each tool alone ("would this help?") and does not see that the deciding evidence is *the diff compared with the failure*.
- **Clairic's yes/no guesses were wrong both ways.** `looks_flaky` was true for the Bun-version failure and false for the real flaky test. Don't trust those two fields; let the final LLM decide from the evidence.
- **Clairic misread a diff.** On #784, expected `[]` vs received `[files…]` came back as an "expected / actual" pair that led the LLM to invent a `null` bug.
- **It was not much faster.** 22.9 s vs 26.7 s, not 8.1 s vs 25.4 s. Downloading the log takes about 2 s; the rest is model calls, and Clef → Clairic → tools → Clairic → LLM run one after another. I did not measure a per-step breakdown.

### Gotchas

- **Clairic bills far more input than the text sent.** A 12k-char log came to about 49k Clairic input tokens with 9 fields. It looks like each field pass is counted. Clairic was about 87% of System One's tokens. It is still cheap ($0.10/M), but "1.9k tokens" only counts the LLM.
- **Raw logs don't fit.** At about 225k tokens they are over Clairic's 64k limit (and Clairic rejects oversized input; it does not cut it). Trimming is required. Our first trimming rule dropped the key diff on private-repo-a #102, because the app logs `level: error` lines in passing tests. Fix: windows around strong marks (`(fail)`, `##[error]`, `exited with code`, `expect(`) go in first.
- **Decoys hurt the all-LLM baseline.** 3 of its 4 failures were turns spent calling decoys (`get_file`, `get_workflow_file`) that return "not available". In the demo all 40 tools were real. So our all-LLM numbers are somewhat worse than a real 40-tool agent's would be.
- **gpt-oss-120b on Workers AI:** tool-call arguments come back as a JSON string. An assistant turn with `content: null` is rejected with a 400 (send `''`). It reasons before answering, so the default output cap cut answers off (we now send `max_tokens: 4096`). It once returned broken JSON (no JSON mode used).
- **Clef reports no token usage.** We estimated it as chars/4.
- **gh prints ANSI codes as the literal text `^[[36;1m`**, not the escape byte.
- **Merged PRs:** the PR's head is green now, so every tool must use the run's sha, not the PR's current head.

### Recommendation

Build it, in the System One shape, but don't copy the demo's tool-pruning step:

1. **Skip Clef tool pruning.** We only need about 6 real tools. Call `get_pr`, `list_pr_files`, `list_failed_jobs`, `get_job_log`, `list_run_attempts` and the base-branch history in code, every time. Pruning only pays when there are 40 *real* tools.
2. **Add a plain-code check: does the failure touch the PR's changes?** Compare the failing test's file and the error's files with `list_pr_files`, and check whether the same test fails on main. That is the flaky signal both pipelines missed.
3. **Keep Clairic for log → facts** (failing test, file:line, error message, expected/actual). Drop the yes/no fields.
4. **One final LLM call** with JSON mode, on Workers AI or Claude.
5. **Expose it as `luca ci-triage <pr-url>`** for `/luca-watch`, `/luca-unstick` and `/luca-pr-address`.

Then re-test on more flaky cases. We had only one real flaky case, so the rerun-vs-fix accuracy is not proven yet.
