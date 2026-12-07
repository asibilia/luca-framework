---
name: luca-product-brief
description: Writes the repo's product brief, `docs/product-brief.md`: the product's goals, its users, what must not break, and its non-goals, from the repo's docs and a short interview with the owner. The product brief is the product advocate's only source, and `/luca-spec-check` runs that advocate once the brief exists. It shows the brief and writes it only after a yes. Use it for `/luca-product-brief`, and whenever someone says write the product brief, update the product brief, what are this product's goals, what must not break, or set up the product advocate, even if they don't name the skill.
argument-hint: "[what changed]"
---

# Write the product brief

The product brief is one short file, `docs/product-brief.md`, that says what this repo's product is for: its goals, its users, what must not break, and what it won't do. The product advocate (`luca-product-advocate`) reads it whole on every run and checks plans against it, so keep it short and true.

You were given: $ARGUMENTS

That is nothing, or a note on what changed (for an update). Talk to the owner in plain words: short sentences, no jargon they didn't use first.

## 1. Read the repo

Read, where they exist: `README.md`, `AGENTS.md` or `CLAUDE.md`, `GLOSSARY.md`, `docs/README.md` and the docs it lists, `docs/adr/`, and each package's README. If `docs/product-brief.md` exists, this is an update: start from it and keep what is still true.

Draft each section from what you read, and note where each line came from. Don't invent: a section the docs don't answer stays empty in the draft.

## 2. Interview the owner, briefly

Ask one section at a time, in this order, at most four rounds. Each time, show your draft lines for that section and ask what's wrong or missing:

1. **Goals**: what the product is for, and what success looks like.
2. **Users**: who uses it, and what each one needs from it.
3. **Must not break**: the promises users rely on (behaviours, data, contracts, costs, speed).
4. **Non-goals**: what the product won't do, even if asked.

Take the owner's words over the docs. If they skip a section, write `Not decided yet.` there.

## 3. Show the brief

Show the whole brief, in this exact shape, under 4,000 characters:

```markdown
# Product brief

<One or two sentences: what the product is, and for whom.>

## Goals

- <goal>

## Users

- **<user>**: <what they need from the product>

## Must not break

- <promise>

## Non-goals

- <non-goal>

## Sources

- <each doc read, by repo path>
- Interview with the owner, <YYYY-MM-DD>
```

Then ask exactly `Write this to docs/product-brief.md?`

## 4. Write it

After a yes, write `docs/product-brief.md`. Don't commit: tell the owner the file is ready to commit, and that from now on the product advocate reads it (`/luca-spec-check` runs it when the brief exists). On a no, the brief stays in this chat.

## What not to do

- Never commit, push or open a pull request.
- Never write the brief without the owner's yes.
- Never edit the product advocate's file: it holds no product knowledge, only the brief does.
- Never paste a path from this computer (absolute, or under `~`), a computer's name, or an account name into the brief: name files by their repo-relative path.
