## CI triage POC: round 3, "Clef decides" (#814)

### What changed

- **New pipeline `system_one_v3`.** It gathers the same evidence as v2 (Clairic facts and code signals). Then Clef picks the verdict with one `choice` question.
  - If Clef's top probability is at or above the cutoff (0.74, taken from round 2), that is the verdict. One LLM call then writes only the cause and evidence, and it can't change the verdict.
  - Below the cutoff, the answer is **"not sure, ask a human"**, with Clef's top two and the facts. No LLM call is made.
- **`luca ci-triage` now uses v3**, with full Clef and a 0.74 cutoff. New flags: `--cutoff` and `--clef-model`. `--json` adds `verdict`, `confidence`, `probabilities`, `top2`, `cutoff`, `clef_model` and `decided_by`.
- **An honest test.** The 15 cases from rounds 1–2 are the tuning set. The **holdout set** is 17 fresh red runs from our repos that nothing was tuned on: 2 rerun, 9 fix_code, 6 fix_setup. Each label was checked against the log, and each rerun has a green run on the same commit. They are in `packages/engine/src/ci-triage/cases-holdout.json`.
  - Only 2 fresh rerun cases could be found: about 200 of the old red runs have no logs left.

### Results on the holdout set (17 cases × 2 runs = 34)

| | v3, full Clef | v3, clef-flash | v2 (LLM decides) | all-LLM |
|---|---|---|---|---|
| Answered | 26 | 25 | 34 | 27 (7 errors) |
| Not sure | 8 | 9 | – | – |
| Right | 20 | 18 | 26 | 21 |
| **Confident-wrong** | **6** | **7** | 8 | 6 |
| … on rerun cases | 4 / 4 | 4 / 4 | 4 / 4 | 4 / 4 |
| … on fix_code | 4 / 18 | 6 / 18 | 10 / 18 | 5 / 18 |
| … on fix_setup | 12 / 12 | 8 / 12 | 12 / 12 | 12 / 12 |
| Median time | 9.8 s | 9.3 s | 10.5 s | 11.7 s |
| Avg cost | $0.0018 | $0.0016 | $0.0022 | $0.0067 |

On the tuning set, full Clef had 0 confident-wrong. **On fresh cases it had 6.** The 0.74 cutoff did not carry over for the three-way verdict.

### Why: the line between "fix code" and "fix setup"

All 6 of full Clef's confident-wrong answers are one kind of case: **the CI workflow or a CI script in the repo is broken.** Examples: a removed `commit-mode` input (0.96), a deploy that needs `--yes` (0.93), and `Argument list too long` in a changeset check (0.79). Our labels say `fix_code`, because a file in the repo must change. Clef says `fix_setup`, because it's "the CI". The causes it wrote were right every time; only the bucket was different. The tuning set had no case like this, so the cutoff never saw it.

Clef-flash also gave one confident wrong **rerun**: a pre-push hook calls `luca`, which isn't installed in CI (rerun at 0.86).

### Rerun vs fix, the decision that matters most

If you merge `fix_code` and `fix_setup` into one "fix" bucket (adding their probabilities), at 0.74:

| | full Clef | clef-flash |
|---|---|---|
| Tuning (30 runs) | 26 right, **0 wrong**, 4 not sure | 28 right, **0 wrong**, 2 not sure |
| **Holdout (34 runs)** | **34 right, 0 wrong**, 0 not sure | 26 right, **2 wrong**, 6 not sure |

Full Clef never told anyone to rerun something that needs a fix, and never said "fix" for a real flake, on either set. That's only 2 fresh flaky cases (4 runs), so it's a good sign, not proof.

### Full Clef vs clef-flash

Use full Clef. It is deterministic (the same probabilities every run), it never had a confident wrong on rerun vs fix, and it costs only about $0.0002 more per triage. Clef-flash's numbers move between runs, and it made both of the confident wrong "rerun" answers.

### Recommendation

1. **Make it a two-step answer.**
   - **Step 1, rerun or fix?** Clef decides, with full Clef and a 0.74 bar. This is the step `/luca-watch` acts on. It's the only one that has held up on fresh cases.
   - **Step 2, code or setup?** Show this as a hint with Clef's probability. Don't act on it alone.
2. **Fix the bucket definitions.** `fix_setup` = something **outside the repo** (runner machine, secrets, repo or org settings, external accounts). Anything fixed by editing a file in the repo, **workflow files included**, is `fix_code`. Then re-test on a **new** holdout. Re-scoring this one after changing the prompt would not be honest.
3. Tighten `touches_change` (round 2), and log every triage with its outcome so the bar can be calibrated over time (`luca models`).
4. Then wire step 1 into `/luca-watch`, `/luca-unstick` and `/luca-pr-address`.
