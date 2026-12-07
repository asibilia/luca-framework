# Luca

Luca turns planned work into a reviewed pull request by running a team of AI agents under strict, code-driven control.

## Language

### Planned work

**Spec**:
A written description of one feature: the problem, the solution, and how it will be tested.
_Avoid_: PRD, plan

**Ticket**:
One thin slice of a spec that can be built, tested, and shown working on its own. Not the same as a wayfinder decision ticket.
_Avoid_: task, todo, phase, increment

**Refactor ticket**:
A ticket that changes how the code is shaped but not what it does, so no new test can fail first.
_Avoid_: chore, cleanup

**Blocked**:
A ticket that waits on another ticket that isn't done yet.
_Avoid_: stuck, waiting

**Ticket for a person**:
A ticket only a person can do, labeled `ready-for-human`. A run leaves it out, along with the tickets that wait on it, and builds the rest.
_Avoid_: human task, manual ticket

### Running the work

**Run**:
One trip of the engine through a spec's tickets, ending in a pull request.
_Avoid_: build, pipeline, session

**Run branch**:
The branch a run's finished tickets join one at a time, and that its one pull request is opened from.
_Avoid_: integration branch, feature branch

**Intake**:
The check, before a run starts, that a spec and all its open tickets are ready to build. It also checks that acceptance criteria hold no placeholders or untestable asks, and none describe behaviour that doesn't change, and that a ticket's renamed-tests table has no malformed row. If anything fails, the run does not start. Tickets for a person are left out, not checked.
_Avoid_: preflight, validation

**Engine**:
The plain code that drives a run and picks every next step.
_Avoid_: orchestrator

**Release**:
A published npm version of Luca. Every run uses the installed one, including runs on Luca itself.
_Avoid_: deploy, install

**Agent**:
One model session doing one role on one ticket.
_Avoid_: subagent, worker

**Helper**:
A read-only Haiku session an agent starts to search the repo; not an agent.
_Avoid_: subagent, searcher agent

**Role**:
The job an agent does in a run, such as test-writer, implementer, or reviewer.
_Avoid_: mode, persona

**Gate**:
A check the engine runs itself, such as the tests or the type checker, that must pass before the run moves on.
_Avoid_: hook, checks

**Slow tests**:
End-to-end tests a repo names in `checks.slow_test`. Luca leaves them out of every ticket's runs, apart from the slow test files that ticket names or changes, and runs them all at the final review.
_Avoid_: e2e gate, long tests

**Per-test results**:
What a test command tells the engine about each test: its file, full name, outcome, time and `expect()` count. `bun` and `junit` commands give them; a `pass_fail` command gives only pass or fail.
_Avoid_: test report, JUnit output

**Test slots**:
The cap a repo sets with `test_concurrency` on how many test runs go at once across a run, so tests that share ports, files, or a database don't collide. A test run waits for a free slot, and the wait never counts toward its time limit.
_Avoid_: test queue, test lock

**Lone rerun**:
The engine's rerun of a ticket's failed red check or gates while no other test run is going, holding every test slot. It comes before any fix round when each old test that failed also failed in another ticket within 10 minutes, so a collision between tickets costs one rerun, not a fix round. A check gets one per ticket.
_Avoid_: exclusive retry, solo run

**Feature map**:
A markdown file (or a folder of markdown pages, one per area) a repo names in `feature_map` that lists each feature and the test files that prove it. The red check refuses a new test file the map doesn't list, so tickets add tests to a feature's files instead of scattering new ones.
_Avoid_: test index, test registry

**Red check**:
The gate that proves a ticket's new tests fail, and every old test still passes, before any code is written. It also refuses more than three tests for one criterion, and any new test the test-writer's criterion mapping doesn't name. A test moved to another file, or a declared rename, is still an old test.
_Avoid_: fail-first check

**Declared rename**:
An old test a ticket's owner lets the test-writer rename, written in the ticket's renamed-tests table (columns File, Old name, New name). The red check judges it under its new name: mapped to a criterion, as a new test that must fail first; unmapped, as an old test that must still pass. Any other old test gone from its file is missing.
_Avoid_: approved rename, test rename

**Declared port**:
An old test a ticket's owner lets the test-writer port to code the ticket adds, keeping its file and name, written in the ticket's ported-tests table (columns File, Tests). It may fail in the red check, before that code exists, and must pass at the gates. Any other old test must still pass in the red check.
_Avoid_: ported test exemption, allowed failure

**Fix loop**:
The capped rounds in which an agent fixes what a gate or a reviewer reported. Reaching the cap makes the run stuck.
_Avoid_: retry loop

**Environment failure**:
A failed red check or failed gates that a test-writer or implementer says are not its ticket's fault, such as a port already in use. It answers `environment` with its evidence, and the engine reruns the check once without using a fix round. A rerun that fails the same way makes the ticket stuck as `environment_failed`.
_Avoid_: flaky failure, infra error

**Leftover scan**:
The gate that stops files an agent left behind, such as scratch scripts or stray notes, from being committed.
_Avoid_: shadow scan, cleanliness check

**Ticket review**:
A fresh reviewer's check that one ticket's committed diff really meets its acceptance criteria, with honest tests.
_Avoid_: code review, self-review

**Final review**:
The review of a whole run's branch through several lenses, before the pull request opens.
_Avoid_: whole-branch review, audit

**Fresh pass**:
The final review's last read before the pull request, in which every lens reads the whole branch again, without earlier findings, after the last fix round.
_Avoid_: re-review, second review

**Lens**:
The single angle a reviewer judges code from, such as security, architecture, or the repo's rules.
_Avoid_: perspective, reviewer type

**Finding**:
One problem a reviewer reports, tagged as a blocker, a should-fix, or a nit.
_Avoid_: issue, comment

**Assumption**:
A call an agent made by itself when something was unclear, listed in the pull request for a person to check.
_Avoid_: guess, open question

**Guard**:
The rules that block an agent's action when its role doesn't allow it.
_Avoid_: stage-gate, permission

**Stuck**:
The state of a ticket, or of the final review, when the engine can't safely pick its next step by itself. The rest of the run keeps going.
_Avoid_: blocked, halted

**Escalation**:
Stuck work asking a person for help.
_Avoid_: halt

**Already-done ticket**:
A ticket whose work is already on the base branch when its run reaches it. It counts as done, not stuck, and the run's pull request closes it.
_Avoid_: stale ticket, duplicate

**Skipped ticket**:
A ticket you chose to leave out of a run after it got stuck. It stays open for a later run, along with the tickets that wait on it.
_Avoid_: dropped, abandoned

**Limit wait**:
A pause until a plan window resets, either because the plan's own limit was hit or because Luca's use reached the usage line. The run carries on by itself afterwards, so it isn't stuck.
_Avoid_: stuck, throttled

**Usage line**:
The share of a plan window, such as the weekly or the 5-hour window, that Luca may use across all its runs before they pause in a limit wait.
_Avoid_: quota, threshold, cap

**Repo wait**:
A pause before intake while an earlier run on the same repo is still going, so two runs on one repo don't slow each other down. The run tells its spec issue once which run it waits for, goes on by itself once that run ends or stops, and is stuck after 24 hours. A run started with `luca-run --alongside` never waits.
_Avoid_: queue, lock

**Run budget**:
The token cap for one run. A run that uses it all is stuck until a person says whether to keep going. A `retry` adds more tokens (half a budget, or the amount named, such as `retry +3M`), not a whole new budget.
_Avoid_: quota, token limit

**Config reload**:
What a resumed run does with the repo's `.luca/config.json`: it takes the new build fields (the prepare command, its time limit, and how many may run at once) and keeps everything else, such as the checks, as the run started with it. A config it can't use leaves the run's own in place.
_Avoid_: hot reload, config refresh

**Watcher**:
An agent that watches a run for its owner, handles a bounded set of routine problems, and hands serious ones to the owner. Started with `/luca-watch`.
_Avoid_: orchestrator, babysitter

**Agent message**:
A one-way heads-up one agent sends another during a run, handed over by the engine at the receiver's next tool call.
_Avoid_: chat, ping, prompt

**Run note**:
A short fact about the repo that an agent learned during a run, handed to later agents in the same run.
_Avoid_: scratchpad, shared context

**Memory**:
A lesson that outlives a run, such as a pattern or a pitfall, kept for future runs to find.
_Avoid_: engram, note, learning

**Recall point**:
A fixed moment in a run when the engine searches memory and hands the results to an agent.
_Avoid_: pre-flight, lookup

**Shadow mode**:
A trial setup for the decision model: the engine asks it every time and records its answer in the journal, but acts on a fixed choice until the journal shows the answers are right. The model pick for a role with a model floor below Opus is the one exception: it takes effect when the decision model is sure enough. With no credentials, or credentials Cloudflare turns down, the decision model is off for the run and nothing is asked.
_Avoid_: dry run, trial mode

**Decision model**:
The model the engine asks which choice it would make: which ticket next, which model, which skills, what kind of failure, how severe a finding is. Its model pick for a role with a floor below Opus takes effect when it clears the confidence bar; every other job stays in shadow mode. It's also asked about each writer's effort, in shadow mode, and never acted on. Today it is Cloudflare's Clef; before, it was TypeSafe's Jev, so the journal's records for it are still named `jev_asked`, `jev_answered`, and `jev_failed`. Its credentials live in Luca's own env file, `~/.config/luca/.env`, never in a repo's `.env`.
_Avoid_: labeling model, Jev (except for the record names)

**Model floor**:
The cheapest model a role may run on, set per role in a repo's config: the decision model picks that model or a stronger one. Only the test-writer, the implementer and the learner have one; a role left out runs Opus, and reviewers have none, since every reviewer and lens always runs Opus.
_Avoid_: minimum model, model tier

**Confidence bar**:
How sure the decision model must be before the engine uses its model pick, 0.5 unless the config says otherwise. Below it, or with no confidence given, the agent runs Opus, unless the launch is in a model trial's trial group.
_Avoid_: threshold, cutoff

**Calibration**:
How well the decision model's confidence predicts whether its answer is right: a calibrated model is right more often when it is surer. `luca models` measures it per job against a reference answer from the journal, and suggests a confidence bar from it.
_Avoid_: accuracy, reliability

**Model trial**:
A share of the writer launches Clef would move to a cheaper model, but isn't sure enough about, that really run on Clef's pick (the trial group), against the same kind of launches that stay on Opus (the control group). Set by `models.trial_share`; off by default. Unlike shadow mode, a model trial acts.
_Avoid_: A/B test, experiment

**Effort**:
How hard an agent thinks before it acts: low, medium, high, xhigh or max. Each role has one; reviewers always run at xhigh.
_Avoid_: thinking budget, reasoning level

**CI triage**:
`luca ci-triage`'s read-only answer to "CI is red on this PR: why, and rerun or fix?". Clef decides rerun or fix when it is sure enough (its own cutoff, 0.74 by default, not the confidence bar), and otherwise says "not sure, ask a human". A fix also gets a hint, code or CI setup, which is never a decision.
_Avoid_: CI doctor, failure classifier

**CI triage log**:
The record, on this computer only, of every CI triage that ran and of what then happened to each run (an **outcome**: rerun passed, rerun failed, fixed, or unknown). `luca ci-triage report` reads it to see how Clef did at each confidence and to suggest a cutoff.
_Avoid_: telemetry, triage journal

### Seeing the work

**Journal**:
The record of everything that happened in a run, step by step. It only ever grows, and it is the one source of truth for where a run stands.
_Avoid_: ledger, telemetry, log

**Checkpoint**:
A step whose finish is written in the journal: its records, then its end. A restarted run picks up each ticket from its last checkpoint and redoes any step that was only half done, without repeating what that step already did outside the engine (a comment, a commit, the PR). A step cut off by three crashes in a row is not redone: its ticket is stuck.
_Avoid_: savepoint, snapshot

**Board**:
The live view of a run: its tickets, its agents, and what each one is doing.
_Avoid_: dashboard, statusline

**Live file**:
A small file the engine keeps in the run folder with what each agent in a turn is doing now, for the board to show between journal records. Each write replaces it whole; it is never part of the journal and never replayed.
_Avoid_: status file, live journal

### Reviewing the work

**Goldfish reader**:
A fresh, read-only reviewer that sees only a plan and the repo, never the conversation behind it, so it finds the gaps an agent would have to guess at. `/luca-spec-check` runs three.
_Avoid_: cold reviewer, fresh eyes

**Advocate**:
An informed reviewer that speaks for one side, the UI kit or the product, and checks a plan (a spec, its tickets, or a wayfinder decision ticket) against it. It reads its sources fresh each time, and every finding says what to do instead. The opposite of a goldfish reader; it never reviews code.
_Avoid_: expert reviewer, elephant

**UI kit advocate**:
The advocate for the UI kit: why it exists, its rules and the owner's decisions, what it's good at, and where a plan fights it. It ships with the kit.
_Avoid_: kit reviewer

**Product advocate**:
The advocate for one repo's product: its goals, its users, and what must not break, read from that repo's product brief. The same in every repo; only the brief differs.
_Avoid_: PM agent, product reviewer

**Product brief**:
One file per repo holding the product's goals, its users, and what must not break, written from the repo's docs and a short interview with the owner. The product advocate's only source.
_Avoid_: PRD, product doc

**Story**:
The written guide to one pull request at one commit: a summary, a map of how the changed files link, and a walk through the change in the order the code runs. The `/luca-pr-prep` skill writes it, and so does a run's story-writer for the pull request the run opened; a reviewer or a review app reads it.
_Avoid_: walkthrough, PR summary, annotation

**Story-writer**:
The role that writes the story for the pull request a run opened. It runs once, after the pull request opens, and reads but never writes.
_Avoid_: storyteller, annotator

**Stop**:
One visit to one file on a story's walk, with the changed regions read there. The first stop is the starting point.
_Avoid_: step, slide, hunk

**Loose ends**:
A story's last stop: the changes the calls don't reach, such as config, types, and deleted files. It is how no changed file is left out of a story.
_Avoid_: misc, other files

**Flag**:
Something in a change that is off, named with the rule it breaks and the line. A story has flags, never scores.
_Avoid_: score, grade, warning

**Shared home, private home**:
Where a story is kept. Shared: comments on the pull request, with the `review-ready` label, for the owner's own repos (see **Your repo**). Private: a file on the owner's computer, with nothing posted, for every other repo. Luca Walk walks a shared story only when the signed-in user wrote its comments; a private story is always theirs.
_Avoid_: public mode, local mode

**Stale story**:
A story written for a commit that is no longer the pull request's head. It loses the `review-ready` label and is brought up to date by running the skill again.
_Avoid_: outdated, expired

**Review owner**:
The person whose review of a pull request is being addressed. The `/luca-pr-address` skill never declines or defers one of their comments: it makes the change or asks them a question.
_Avoid_: reviewer (any reviewer, bots included), author

**Alert**:
A check run annotation on a pull request: something a check said about a line, shown in GitHub's Alerts panel. It has no thread, so it is answered in the summary comment.
_Avoid_: check failure, warning

**Changes wanted**:
The review owner's verdict that a pull request needs more work, carried by the `changes-wanted` label where GitHub won't let them request changes on their own PR. `/luca-pr-address` starts from it and takes it off when it is done.
_Avoid_: rejected, blocked

**Luca Walk**:
The VS Code extension the owner reviews a pull request in. It reads the pull request's story, walks its stops in full-file diffs, and sends the owner's feedback as one GitHub review.
_Avoid_: review tool, viewer, luca-review

**Review record**:
What Luca Walk keeps after every review it sends: the commit reviewed and the files that looked good, so the next visit walks only what changed. It is always kept on the owner's computer, and in the owner's own repos it is also the hidden last line of the review.
_Avoid_: review marker, review state

**Your repo**:
A repo whose owner is the signed-in GitHub user's own account. An organization's repo is not, even one the owner runs, and no repo is when `gh` can't say who is signed in. It is the one rule behind a story's default home and what Luca Walk does on GitHub: in a repo that isn't yours it changes no labels and posts no review record. Luca Walk starts `claude` in the checkout only on your own pull request in your repo; anywhere else it offers a command to copy that starts `claude` in a new empty folder.
_Avoid_: owned repo, my repo, trusted repo

