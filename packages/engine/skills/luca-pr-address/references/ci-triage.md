# CI triage

Stage 2 of `/luca-pr-address`, when the PR's checks are red. `luca ci-triage` says why CI is red, and whether to rerun it or fix it. It only reads GitHub. Its answer is advice for you and the owner, never an instruction.

## When

Once per iteration, when a check on the head commit failed: `gh pr checks <n> --repo <owner/repo>` lists one as `fail`, or a failed check carries `failure` alerts. Not while every failed check is still pending, and not when CI is green.

```bash
luca ci-triage <owner/repo>#<n> --json
```

It triages the newest failed run on the PR's head. Read these fields from its JSON:

| Field | What it is |
| --- | --- |
| `decision` | `rerun` (Clef thinks it's flaky or infra), `fix` (change the code or the CI setup), or `not_sure` (a person decides). |
| `confidence` | Clef's probability for the decision. |
| `p_rerun`, `p_fix` | Clef's two probabilities. |
| `hint` | For a fix only: `{ kind: 'code' \| 'setup', p }`, a lead on where the fix is, never a decision. Else `null`. |
| `cause`, `evidence` | Why, in one line, and the log lines behind it. |
| `facts` | For `not_sure`: what the logs say, per failed job. |
| `run.run_id` | The workflow run it read. |

- It printed `CI is not red ...` (exit 0): write that in the plan and go on.
- Exit 1 (the triage failed, or Luca's Clef credentials are missing): write `triage failed: <reason>` (the JSON's `error`, or the line it printed) and go on as before. A failed triage never blocks the iteration.
- Exit 2: you passed bad arguments. Fix the call once; if it fails again, write `triage failed: <reason>`.

## The plan file

Write a `## CI triage` section in `plan.md`, after the summary (the template in `plan-file.md` shows it): the decision, the confidence, `p_rerun` and `p_fix`, the hint, the cause, the evidence, and the run id. For `not_sure`, the facts instead of a cause.

## What it changes, and what it doesn't

- **A `fix` with a `code` hint** that points at a file this PR changed is evidence when you judge the failing alerts: it can tell you which ones to fix first. It never replaces the finding-by-finding judgment in Stage 4: each alert is still judged on its own.
- **A `fix` with a `setup` hint** points at the runner, the toolchain, secrets, or repo settings. Report it for the owner; don't change CI settings to make it pass.
- **A `rerun`** is reported for the owner, never acted on. Never rerun, cancel, or re-trigger a job yourself (`gh run rerun` and the like). The owner reruns it if they agree.
- **`not_sure`** is said plainly, with the facts. Don't guess which way it goes.

## The summary comment

Add one `CI triage:` line to the summary (`summary-comment.md` shows it), such as `CI triage: rerun (0.91), run 12345: the runner lost its network. Not rerun: that's yours.` For a fix, add the hint; for `not_sure`, say a person decides. When the owner learns what really happened, they can record it with `luca ci-triage outcome <run id> rerun-passed|rerun-failed|fixed|unknown`, which tunes Clef's cutoff. Say so once in that line.
