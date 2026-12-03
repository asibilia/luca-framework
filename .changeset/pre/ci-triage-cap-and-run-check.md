---
"@luca/engine": minor
---

`luca ci-triage` reads at most 5 failed jobs per triage (one Clairic call each) and names the skipped ones in the facts and the answer's evidence, and `--run` must now belong to the PR (its commit is the PR's head, or it ran on the PR's head branch), else it exits 1 with a clear error. The CI triage bench and research notes no longer name private repos: those cases use `example-org/private-repo-*` with fake PR numbers, run ids and SHAs, and generic secret names ([#814](https://github.com/asibilia/luca-framework/issues/814))
