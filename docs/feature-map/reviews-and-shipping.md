# Reviews and shipping

How a ticket and the whole run branch are reviewed, and how a run ends in a PR.

## The ticket review

A fresh reviewer checks that one ticket's committed diff meets its acceptance criteria, and findings go back to a fixer in a capped loop.

Reached by: every ticket, after its gates pass; the board shows it as "Reviewing".

Tests:

- `packages/engine/src/core/decide-review.test.ts`
- `packages/engine/src/core/ticket-review.e2e.test.ts`
- `packages/board/server/review-fix-loop.test.ts`
- `packages/engine/src/core/decide-other-role.test.ts`
- `packages/engine/src/core/ticket-review-other-role.e2e.test.ts`
- `packages/board/server/review-fix-other-role.test.ts`

## The final review and shipping

Five lenses review the whole run branch before the PR opens, with their own fix rounds, and a stuck final review can be shipped by the owner's `ship` reply. After a fix round, a fresh pass of all five lenses reads the whole branch once more, without earlier findings; its blockers get one fix round and one re-check, and what is still open tops the PR.

Reached by: every run, once its tickets are done or skipped; the board shows the five lenses.

Tests:

- `packages/engine/src/core/decide-final-review.test.ts`
- `packages/engine/src/core/decide-final-review-pr.test.ts`
- `packages/engine/src/core/decide-final-review-fresh.test.ts`
- `packages/engine/src/core/final-review.test.ts`
- `packages/engine/src/core/final-review.e2e.test.ts`
- `packages/engine/src/core/lens-turn-limit.e2e.test.ts`
- `packages/engine/src/core/run-ship-uncommitted.test.ts`
- `packages/engine/src/core/run-ship-uncommitted.e2e.test.ts`
- `packages/board/server/final-review-panel.test.ts`
- `packages/board/server/final-review-hidden.test.ts`

## The pull request and changesets

A run ends in one PR with a Summary, Merge danger, and Evidence, its open findings, the tickets whose agents ran out of turns, and the run's changeset in a repo that uses changesets.

Reached by: the end of every run that built something; a spec with more than one release label is refused at intake.

Tests:

- `packages/engine/src/core/pull-request-text.test.ts`
- `packages/engine/src/core/evidence-text.test.ts`
- `packages/engine/src/core/run-pull-request.test.ts`
- `packages/engine/src/core/run-pull-request.e2e.test.ts`
- `packages/engine/src/tracker/github-tracker-draft.test.ts`
- `packages/engine/src/core/decide-changesets.test.ts`
- `packages/engine/src/core/decide-changesets-reviewers.test.ts`
- `packages/engine/src/core/run-changeset.e2e.test.ts`
- `packages/engine/src/core/decide-release-labels.test.ts`

## The PR story

The `/luca-pr-prep` skill writes a pull request's story: a versioned guide that walks a reviewer through the change in call order, checked against one schema, and saved as PR comments with the `review-ready` label in the owner's own repos or as a private file anywhere else. A posted story holds no path from the computer that wrote it.

Reached by: `/luca-pr-prep [PR number or URL]` in Claude Code; `readStory` and `unpackStory` from `@luca/engine` in a reader.

Tests:

- `packages/engine/src/story/story-schema.test.ts`
- `packages/engine/src/story/story-comments.test.ts`
- `packages/engine/src/story/story-redaction.test.ts`
- `packages/engine/src/story/story-store.test.ts`
- `packages/engine/src/story/story-cli.test.ts`
- `packages/engine/src/tracker/github-tracker-story.test.ts`
- `packages/engine/src/tracker/in-memory-tracker.test.ts`
- `packages/engine/src/story/story-exports.test.ts`
- `packages/engine/src/story/story-shift.test.ts`
- `packages/engine/src/story/story-shift.e2e.test.ts`
- `packages/engine/skills/luca-pr-prep/skill-text.test.ts`
- `packages/engine/skills/luca-pr-prep/scripts/pr-story-bundle.test.ts`

## A run's own PR story

A run that opens its pull request writes that pull request's story: a read-only story-writer reads the run branch with a prompt of the pull request, its changed files, the capped diff, the run's spec and built tickets with their criteria, what the run was unsure about (open findings and agents' assumptions) and the rule files; the engine fills in what it knows, checks the story with the story schema and each change's serves references against the run's spec and built tickets, writes `story.json` to the run folder and saves it through the tracker. A refused story goes back to the same session; after three failed tries, or a save the tracker refuses, the story is skipped and the run ends as it would have. `pr_story: false` turns it off.

Reached by: every run that opens its pull request, unless the config sets `pr_story` to `false`.

Tests:

- `packages/engine/src/core/execute-story.test.ts`
- `packages/engine/src/core/run-story.e2e.test.ts`
- `packages/engine/src/core/run-story-tries.e2e.test.ts`
- `packages/engine/src/core/run-story-type-change.e2e.test.ts`
- `packages/engine/src/core/run-story-skip-report.e2e.test.ts`
- `packages/engine/src/core/run-story-asks.e2e.test.ts`
- `packages/engine/src/core/run-story-serves.e2e.test.ts`
- `packages/engine/src/core/run-story-crashes.e2e.test.ts`

## Addressing a review

The `/luca-pr-address` skill works through a reviewed pull request: it fetches every finding from the line comments, the review texts and the check run annotations, fixes, asks, defers or declines each one, replies on its thread, and brings the PR's story up to date, never declining or deferring a comment from the review's owner.

Reached by: `/luca-pr-address [PR number or URL]` in Claude Code.

Tests:

- `packages/engine/skills/luca-pr-address/scripts/pr-findings.test.ts`
- `packages/engine/skills/luca-pr-address/scripts/summary-cover.test.ts`
- `packages/engine/skills/luca-pr-address/scripts/fetch-findings.test.ts`
- `packages/engine/skills/luca-pr-address/scripts/fetch-findings-main.test.ts`
- `packages/engine/skills/luca-pr-address/skill-text.test.ts`
- `packages/engine/skills/luca-pr-address/workflow-script.test.ts`
