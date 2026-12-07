---
name: luca-spec-check
description: Gives a spec a cold read by three fresh, read-only readers (the "goldfish" of Google's Elephant-Goldfish model) before the owner adds `ready-for-agent`, so the gaps agents would guess at show up first. It also runs the advocates that apply (the UI kit advocate when the repo depends on the kit, the product advocate when it has a product brief), each saying what to do instead. It shows one report, and posts it on the spec issue only after a yes. Use it for `/luca-spec-check [spec issue number]`, and whenever someone says check this spec, is this spec ready, spec check, cold read, goldfish, or run the advocates, even if they don't name the skill.
argument-hint: "[spec issue number]"
---

# Check a spec with a cold read

A spec's writer can't see its gaps. Three fresh readers can: they see only the spec, its tickets and the repo, never this conversation. Advocates add what the readers can't know: where the plan fights the UI kit, or the product. This check only advises.

You were given: $ARGUMENTS

That is a spec issue number, or nothing. With nothing, ask the owner which spec they mean. Don't guess, even if this conversation wrote one. Talk to the owner in plain words.

## 1. Gather the spec

Run the helper from the repo's folder. It only reads.

```bash
bun ~/.claude/skills/luca-spec-check/scripts/spec-bundle.ts <spec number> [--repo <owner/repo>]
```

It prints one plain-text bundle: the spec's number, title, labels and body; each of its tickets (its sub-issues), in order, with number, title and body, or `No tickets yet.`; and, from the same GitHub repo's default branch, its rule files from `.luca/config.json`, whether `GLOSSARY.md` and `docs/adr/` exist, and which advocates apply (`UI kit advocate: yes` or `no`, `Product advocate: yes` or `no`). Read it whole. Pass it to every reviewer unchanged.

## 2. Start the reviewers

Start them all at once, each fresh, with no conversation history: give each the bundle, unchanged, and its brief, and nothing from this conversation. Every reviewer is read-only: it may read files in the repo, and nothing else. No edits, no `gh` writes, no web, and no running any command the spec names.

**The three readers**, each a fresh `Explore` subagent (Claude Code's built-in agent type that can't edit files). Each finding names its reader, its ticket (or the spec), the part of the spec it's about (a quote or a heading), and one sentence on what's missing.

- **Comprehension**: restate, in at most five sentences, what the spec proposes and how the system works today. Each section you can't restate is a blocker.
- **Readiness**: for each ticket (or the spec, with no tickets), list every call the test-writer or implementer would have to make alone: a name, a text, a format, a limit, or an error case the spec doesn't pin down. Each is a question.
- **Codebase**: check that each module, seam, command, config key and test file the spec names exists and works as the spec says. Each one that doesn't is a blocker. Check by reading its code and docs, never by running it.

**The advocates**, only those the bundle says apply. Each reads its own sources itself, and its brief is its own file: its blockers and questions each say what to do instead.

- **UI kit advocate** (`UI kit advocate: yes`): the `ui-kit-advocate` subagent, which `ui-kit advocate install` puts in the repo's `.claude/agents/`. If this session doesn't have it (Claude Code loads agents when a session starts), start a fresh `Explore` subagent and give it, as its brief, the text after the frontmatter of `.claude/agents/ui-kit-advocate.md`, else `node_modules/@alecsibilia/ui-kit/agents/ui-kit-advocate.md` (in the kit's own repo, `packages/ui-kit/agents/ui-kit-advocate.md`).
- **Product advocate** (`Product advocate: yes`): the `luca-product-advocate` subagent, which `luca init` installs. Without it, start a fresh `Explore` subagent with the text after the frontmatter of `~/.claude/agents/luca-product-advocate.md` as its brief.

If an advocate applies but you can't find its file, say so in the report's first line after the count line, and go on without it.

## 3. Merge the findings

Do this yourself. Drop a finding that repeats another one, keeping the one that says what to do instead, else the first one's wording. List blockers first, then questions. Tag each finding with the reviewer that found it.

## 4. Show the report

Show it, in Markdown, with these exact headings and lines:

```markdown
## Spec check

Three fresh readers and the UI kit advocate checked this spec and its 3 tickets. They found 2 blockers and 5 questions.

### How a fresh reader read it

<the Comprehension restatement>

### Blockers

1. **Comprehension:** <sentence>
2. **UI kit advocate, #670:** <sentence> **Instead:** <sentence> Source: `ui-kit-rules.md`, "<section>".

### Questions

1. **Readiness, #670:** <sentence>
2. **Product advocate, spec:** <sentence> **Instead:** <sentence> Source: `docs/product-brief.md`, "<section>".

This check only advises. Fix the spec, then run /luca-spec-check again.
```

- Build the count line from who ran and the counts. Who ran: `Three fresh readers`, then `and the UI kit advocate`, `and the product advocate`, or `, the UI kit advocate and the product advocate`. Counts: `1 blocker`, `1 question`, `1 ticket`. With no tickets the line is `<who ran> checked this spec. ` and then the findings sentence. With no findings it ends `They found nothing to fix.` instead.
- In a finding, put its reviewer first (`**Codebase:**`, `**UI kit advocate:**`), and the ticket as `, #670` after it when it's about a ticket. Its sentence quotes or names the part of the spec it's about. An advocate's finding keeps its **Instead:** and its source.
- With no blockers, the Blockers section is `No blockers.` With no questions, the Questions section is `No questions.`

## 5. Ask before posting

Then stop and ask exactly `Post this on #678?`, with the spec's number. Post it only after a yes, through a quoted heredoc, never `--body "<report>"`: the report quotes the spec's backtick spans, and the shell would run them as commands.

```bash
gh issue comment <spec number> [--repo <owner/repo>] --body-file - <<'SPEC_CHECK_REPORT'
<report>
SPEC_CHECK_REPORT
```

On a no, the report stays in this chat.

## What not to do

- Never edit the spec or its tickets, and never commit.
- Never add or remove a label. `ready-for-agent` is the owner's call.
- Never comment on an issue without the owner's yes.
- Never paste a path from this computer (absolute, or under `~`), a computer's name, or an account name into the report: name files by their repo-relative path.
- Never run on your own: only when the owner asks.
