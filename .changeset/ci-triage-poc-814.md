---
"@luca/engine": patch
---

Add `luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model <id>] [--json]`, a read-only answer to "CI is red: why, and rerun or fix?". Clairic reads the failed logs into facts, plain code adds signals, and Clef gives a two-step answer: rerun or fix when it is at or above the cutoff (default 0.74), else "not sure, ask a human"; a fix gets a code-or-setup hint, never a decision. One LLM call writes the cause and evidence. Needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in `~/.config/luca/.env` ([#814](https://github.com/asibilia/luca-framework/issues/814))
