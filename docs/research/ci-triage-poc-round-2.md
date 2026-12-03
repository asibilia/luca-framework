## CI triage POC: round 2 (#814)

Round 1 is above. This round adds code-computed signals, more flaky cases, and a `luca ci-triage` command.

### What changed

- **More cases: 15 instead of 6.** Six are real "rerun" cases, found read-only: runs that failed and then passed on a rerun of the same commit. They are a Cloudflare 504, "other side closed", an npm "Failed to save packument", a GitHub GraphQL error, a 60 s test timeout, and round 1's clock-based test. There are 6 `fix_setup` cases (Bun mismatch ×3, missing signing env, missing signing certificate secret, the "Actions may not create PRs" repo setting) and 3 `fix_code` cases. The tools read the failed attempt, so a later green rerun can't leak the answer.
- **New pipeline `system_one_v2`:**
  - No Clef tool-picking. Code always fetches the PR, its changed files, the failed jobs and logs, the run attempts and the base-branch history.
  - Clairic fills the tool inputs, and reads each log into facts only: test, file:line, error, expected/actual.
  - **Signals computed in code:**
    - `touches_change`: does the failure touch the PR's files?
    - `only_config_changed`
    - setup signals: version mismatch, missing tool, missing secret or env, permissions
    - transient signals: 5xx, connection resets, registry, rate limits, test timeouts
    - base-branch history
  - One final LLM call (gpt-oss-120b, strict JSON schema). It never failed to parse.
  - A Clef `choice` cross-check (rerun / fix_code / fix_setup), recorded but not used to decide.
- **`luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--json]`:** read-only. It finds the newest failed run on the PR's head and runs v2.

### Results (15 cases × 2 runs = 30 per pipeline)

| | all-LLM | System One (round 1) | System One v2 |
|---|---|---|---|
| Answered | 25 / 30 | 30 / 30 | 30 / 30 |
| Verdict right | 23 / 30 | **26 / 30** | 25 / 30 |
| … on `rerun` cases | 5 / 12 | 8 / 12 | 7 / 12 |
| … on `fix_code` | 6 / 6 | 6 / 6 | 6 / 6 |
| … on `fix_setup` | 12 / 12 | 12 / 12 | 12 / 12 |
| Median time | 20.2 s | 13.2 s | **12.2 s** |
| LLM calls | 5.6 | 1 | 1 |
| Avg cost | $0.0066 | **$0.0022** | $0.0024 |

**Clef cross-check (not used to decide):** 26 / 30 right, about 0.2 s and about $0.0002 per call. Clef is deterministic: same answer both runs. On every case it got right, its top probability was **0.74 or more**. On both cases it got wrong (private-repo-a #102, luca #505), its top probability was **about 0.6**.

### What we learned

- **Everything except `rerun` is solved.** All three pipelines get `fix_code` and `fix_setup` right every time.
- **`rerun` is the hard one, and the signals didn't fix it.** v2's signals were right on private-repo-a #102: the failure doesn't touch the change, only config changed, and main was green 8 of 10. The final LLM still answered `fix_code`, because a failing assert "looks like a bug". On luca #174 the npm 409 in the log pulled the model toward "version already exists" in 1 of 2 runs.
- **`touches_change` is too loose on big PRs.** Matching by package said "yes" on luca #505 (41 files changed), which pushed it to `fix_code`. Only file- or test-name matches should count.
- **Clef's confidence is a usable "not sure" flag.** With a bar of 0.7, Clef would have answered 13 of 15 cases, all right, and flagged the other 2 for a human. Caveat: the bar was picked after seeing these 15 cases, so it still needs checking on new ones.
- **Clairic still misreads expect diffs.** It put the whole diff in `expected` and `"0"` in `actual` on private-repo-a #102. It also had one 60 s latency outlier.

### Recommendation

1. Ship `luca ci-triage` on v2's evidence and signals.
2. **Let Clef pick the verdict, using the facts and signals, with a confidence bar.** At or above the bar: use Clef's verdict, and have the LLM write only the cause and evidence for that verdict. Below the bar: say "not sure", show the signals, and let the owner or `/luca-unstick` decide. This is cheaper and steadier than having the LLM decide, and its mistakes show up as "not sure" instead of a wrong answer.
3. Tighten `touches_change` to file and test-name matches.
4. Log every triage and the eventual outcome (rerun went green, or a fix commit followed), so the bar can be calibrated like the other Clef jobs (`luca models`).
5. Then wire it into `/luca-watch`, `/luca-unstick` and `/luca-pr-address`.
