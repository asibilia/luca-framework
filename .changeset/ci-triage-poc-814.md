---
"@luca/engine": patch
---

CI triage proof of concept: race an all-LLM agent against Clef + Clairic "System One" pipelines on red PRs, and add a read-only `luca ci-triage <pr-url | owner/repo#N>` command where Clef decides rerun / fix code / fix setup above a confidence cutoff and says "not sure" below it ([#814](https://github.com/asibilia/luca-framework/issues/814))
