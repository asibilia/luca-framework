---
"@luca/engine": minor
---

`luca ci-triage` logs every triage locally, adds `outcome` and `report` to tune the cutoff, and /luca-watch, /luca-unstick and /luca-pr-address run it when a PR's CI is red. The log stays on this computer (`~/.local/state/luca/ci-triage/log.jsonl`, or `LUCA_CI_TRIAGE_LOG`). `luca ci-triage outcome <run-id> <outcome>` writes down what happened to a run; `luca ci-triage report` finds outcomes on GitHub (read-only), then shows how Clef did per confidence band and the lowest cutoff with no confident wrong call ([#814](https://github.com/asibilia/luca-framework/issues/814))
