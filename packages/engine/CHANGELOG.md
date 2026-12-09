# @luca/engine

## 14.0.0-alpha.48

### Patch Changes

- 94e4e92: Allow known HTML and SVG element tags, PascalCase component names, and generic types inside code spans during intake criteria checks (#872), while continuing to flag real placeholders.
- 9a80140: Extend the leftover scan so `leftover_allow` applies to unimported code files as well as markdown (#896), recognize UI-kit and Alchemy convention files (`entry-server.*`, `entry-client.*`, `alchemy.run.*`, `*.services.ts`, `*.component.tsx`, `*.task.lazy.ts`, `*-island.lazy.tsx`, `*.worker.*`, `*.probe.ts(x)`, `src/{site,sitemap-sources,resources,security,browser-tasks}.ts`, `src/document.tsx`, and `worker/{server-app,objects,live}.ts`) as loaded by name (#897), and treat new code files under `fixtures/` and `*.check.ts(x)` type proofs as used (#886).

## 14.0.0-alpha.47

### Patch Changes

- 5331d8a: Adds the product advocate, `/luca-product-brief`, and advocates in `/luca-spec-check` (#846). The product advocate (`luca-product-advocate`) is a read-only Claude Code subagent, the same in every repo, that reviews a plan against the repo's `docs/product-brief.md` and says what to do instead; `luca init`, `luca upgrade` and `luca doctor --fix` copy it to `~/.claude/agents/`. `/luca-product-brief` interviews the owner and writes that brief. `/luca-spec-check` still runs its three fresh readers, and now also the UI kit advocate when the repo depends on `@alecsibilia/ui-kit` and the product advocate when the brief exists, in one report with each finding tagged by its reviewer.

## 14.0.0-alpha.46

### Minor Changes

- 2dd45ad: `luca ci-triage` reads at most 5 failed jobs per triage (one Clairic call each) and names the skipped ones in the facts and the answer's evidence, and `--run` must now belong to the PR (its commit is the PR's head, or it ran on the PR's head branch), else it exits 1 with a clear error. The CI triage bench and research notes no longer name private repos: those cases use `example-org/private-repo-*` with fake PR numbers, run ids and SHAs, and generic secret names ([#814](https://github.com/asibilia/luca-framework/issues/814))

## 14.0.0-alpha.45

### Minor Changes

- 3d24d1b: `luca ci-triage` logs every triage locally, adds `outcome` and `report` to tune the cutoff, and /luca-watch, /luca-unstick and /luca-pr-address run it when a PR's CI is red. The log stays on this computer (`~/.local/state/luca/ci-triage/log.jsonl`, or `LUCA_CI_TRIAGE_LOG`). `luca ci-triage outcome <run-id> <outcome>` writes down what happened to a run; `luca ci-triage report` finds outcomes on GitHub (read-only), then shows how Clef did per confidence band and the lowest cutoff with no confident wrong call ([#814](https://github.com/asibilia/luca-framework/issues/814))

### Patch Changes

- 22a9260: Add `luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model <id>] [--json]`, a read-only answer to "CI is red: why, and rerun or fix?". Clairic reads the failed logs into facts, plain code adds signals, and Clef gives a two-step answer: rerun or fix when it is at or above the cutoff (default 0.74), else "not sure, ask a human"; a fix gets a code-or-setup hint, never a decision. One LLM call writes the cause and evidence. Needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in `~/.config/luca/.env` ([#814](https://github.com/asibilia/luca-framework/issues/814))

## 14.0.0-alpha.44

### Minor Changes

- e95b832: Stories gain optional map groups, noise files and a pinned ask, and the story writers fill them in; Luca Walk's Map panel becomes a flow with lanes, a "you are here" header, folded noise and per-stop side panels, and Walk adds "This stop looks good", inline diff and left-sidebar Context defaults, and status bar quick actions ([#776](https://github.com/asibilia/luca-framework/issues/776)).

## 14.0.0-alpha.43

### Patch Changes

- f3e9e5c: The red check now lets a ticket's owner declare ported tests: old tests the test-writer ports to code the ticket adds, keeping their file and names, so they can only pass once that code exists. A ticket names them in a markdown table with the columns File, Tests (under `## Ported tests`), one row per file and a full test name, a `describe('...')`, or `*` for every test in the file. Before, a ported test failed the red check as `no longer passes` (or `is missing` when its file didn't load), the test-writer undid the port, and the ticket went stuck. Now a declared port may fail in the red check, with a note, and must still be in its file under its name; the gates must see it pass, as before. Any other old test that fails is still a problem, and the problem now says only the table lets one fail. A failing declared port no longer counts as a shared old-test failure, so it doesn't start a lone rerun. Intake refuses a malformed row, naming the row and the fix. The test-writer and implementer instructions, and the red check's fix-loop message, say the same.

## 14.0.0-alpha.42

### Patch Changes

- 6925e50: The red check now accepts a test the ticket's owner lets the test-writer rename. A ticket declares its renames in a markdown table with the columns File, Old name, New name (under `## Renamed tests`, or any heading), one row per test or per `describe('...')`. Before, any old test renamed in place was `missing` and the ticket went stuck, even an approved one. Now a declared rename is judged under its new name: mapped to a criterion, it is a new test that must fail first; unmapped, it is an old test that must still pass. A rename the table doesn't name is still missing, and the problem now says only the table may rename a test. Intake refuses a malformed row (no name in backticks, the same old and new name, a repeated old or new name, or a describe mixed with a test name), naming the row and the fix. The test-writer's, implementer's and red check fix-loop instructions say the same.

## 14.0.0-alpha.41

### Patch Changes

- e049d36: `luca check` now runs every check without git's repo-local environment variables (`GIT_DIR`, `GIT_INDEX_FILE`, `GIT_WORK_TREE`, `GIT_OBJECT_DIRECTORY`, `GIT_COMMON_DIR`, `GIT_CONFIG_PARAMETERS` and the rest of `git rev-parse --local-env-vars`, plus `GIT_CONFIG_KEY_<n>`/`GIT_CONFIG_VALUE_<n>`). Run from a git hook, they made tests that build scratch repos write to the real repo: its config, branch and tags. Other `GIT_*` settings, such as `GIT_SSH_COMMAND`, are kept. The recommended `pre-push` hook now also runs `unset $(git rev-parse --local-env-vars)` before `exec luca check --skip-slow`. It also exits 0 when `$CI` is set, and the documented `prepare` script doesn't turn the hooks folder on in CI, so a CI job's push (such as changesets/action's Version PR) never runs the hook.

## 14.0.0-alpha.40

### Patch Changes

- 6d2ea25: New `luca check` command: it runs the checks in the current repo's `.luca/config.json` (test, slow_test, types, lint), the same code as Luca's PR check, with `--only <names>` (for example `--only lint,types`) and `--skip-slow`. It exits 1 if any check failed and prints a short summary. Use it from a repo's `.githooks/pre-push`. Inside a Luca run, `LUCA_SKIP_HOOKS=1` is set for every process the run starts, so hooks that check it skip the checks the run's gates already ran, and the engine's pushes pass `--no-verify` like its commits. Luca now opens a run's pull request as a draft and marks it ready for review once the final review passed, so a repo's PR check that skips drafts runs once per run. A shipped final review's PR stays a draft for you to mark ready.

## 14.0.0-alpha.39

### Patch Changes

- 72d392c: Safer agents on Antigravity (`agy`). The guard hook's command now quotes Bun's and the hook script's paths, so a path with a space no longer turns every guard off. A `run_command` is refused when its command line names a secret file under your home folder (`~/.ssh`, `~/.gemini` and the rest, however home is spelled) or Luca's guard state for the session; this is a best-effort check on the command's text, not a sandbox. A `run_command` whose `Cwd` is outside the worktree is refused, and an `rm`'s paths resolve from that `Cwd`. The turn limit counts each `agy` process on its own, so a follow-up gets its full turns, and a missing `invocationNum` is counted instead of letting the agent run without a limit. A task that only mentions "quota" or "429" is no longer taken for a quota stop. The model score report (`luca models`) now scores Gemini tickets under their Gemini model, judged against the strongest Gemini model. An agent launched with messaging on `agy` gets a one-time warning that agent messages aren't delivered there yet.

## 14.0.0-alpha.38

### Patch Changes

- b36943e: What Luca itself posts on GitHub (its comments, a pull request's title and body, and a shared PR story) no longer shows paths from your computer. A stuck comment names the worktree relative to Luca's runs folder (such as `runs/<run id>/tickets/11`) and says that `/luca-unstick` on the computer that ran the run shows its full path. Other paths it recognizes, such as one in a stuck comment's last error, become `[runs]`, `[worktree]`, `[tmp]`, `[home]` or `[outside]`, keeping at most the file's own name after a home folder, and a computer's name becomes `[host]`. This works on the path shapes Luca knows (home, temp and state folders, in their usual forms), so a path written some other way can still get through. It doesn't reach text an agent posts itself with `gh`, or files agents commit: Luca's agents and the `luca-pr-address`, `luca-retro` and `luca-spec-check` skills are only told to use repo-relative paths.

## 14.0.0-alpha.37

### Minor Changes

- 18eb879: `@luca/engine` (and so `@alecsibilia/luca`): `/luca-pr-address` now skips the hidden review-record line that Luca Walk adds to the end of each review it sends, so that line is never treated as a finding.

  `luca-walk`: Luca Walk is a new VS Code app. It opens a pull request, walks you through its story one stop at a time in full-file diffs, lets you write comments as drafts, and sends them as one GitHub review. It is private and is installed from a `.vsix` file. ([#752](https://github.com/asibilia/luca-framework/issues/752))

### Patch Changes

- 60f958a: Luca Walk now acts safely on repos and pull requests that aren't yours. In a repo whose owner isn't your own GitHub account, it changes no labels, keeps its review record on your computer instead of posting it, shows a "Not your repo" badge, and offers a command to copy instead of starting `claude` in the pull request's checkout. On someone else's pull request, "Just comments" comes first and approving or requesting changes asks you to confirm. Everywhere, a story or a `luca-pr-address` comment is believed only when you wrote it.

  The engine exports `isOwnRepo`, the one "your repo" rule its default story home already used.

## 14.0.0-alpha.36

### Minor Changes

- c36d97e: Every run that opens a pull request now writes the PR's review story too: in your own repos it is posted on the PR with the `review-ready` label, in any other repo it is saved on your computer, and set `pr_story: false` in `.luca/config.json` to turn it off (#741).

### Patch Changes

- 66abcae: New `/luca-pr-address` skill, installed by `luca init` and `luca upgrade`: it addresses a pull request's review. It fetches every finding (line and file comments, each review's own text, and check run annotations), judges each one independently, then fixes it, asks about it, defers it or declines it, and replies on its thread. Comments from the review's owner are never declined or deferred: the agent fixes them or asks a question. It runs the repo's own checks, commits, pushes, posts one summary comment, and ends by refreshing the PR's story so it is `review-ready` again. A summary answers only the findings it lists, so a comment that arrives while a run is working stays open; the helper checks each summary before it is posted, keeps a comment's range and whether it is on a whole file, and waits for checks for a bounded time. It never merges and never force-pushes (#740).
- bb9bf7e: New `/luca-pr-prep` skill, installed by `luca init` and `luca upgrade`: it writes a pull request's story, a guide that walks a reviewer through the change in call order with the why, the proof, and the counted blast radius of every changed region. The story's format is one versioned schema (`StorySchema`, exported from the engine). In your own repos the story is posted as PR comments with the `review-ready` label; in any other repo it is saved on your computer and nothing is posted. A reader looks in both places, and an old copy in one never hides a fresh story in the other; `findStory` and `pickStory` are exported so every reader follows that rule. When new commits land, the helper's `shift` command moves the story's line numbers to the new commit and lists what the commits edited, so a kept change never points at the wrong lines (#738).

## 14.0.0-alpha.35

### Patch Changes

- 09ca4e2: Upgrade the Paseo SDK (`@getpaseo/client`, `@getpaseo/plugin`) from 0.9.1 to 0.14.0.
- 10ef1b1: A step that ends while the engine is deciding no longer runs a second time. The engine read the journal, then awaited (the usage line's files) before starting steps; a step that ended in that gap freed its ticket, and the decision, made from before it ended, started the same step again. In one run a ticket joined the run branch twice in a row, and the second, empty join wiped the record of the first. The engine now decides again when a step ends during a decision, and a join of a ticket that has already joined leaves the run branch and its join record alone (#719).
- 268bfd4: `/luca-watch` and `/luca-unstick` now see the live engine of a run started with `luca-run --spec <n>` and no `--run-id`. The engine makes the run id itself, so no command line names it, and the watcher reported `engine_gone` for a running run (#727). The engine now writes its pid into the run's live file (`live.json`), and both helpers count the engine as live exactly while that pid runs, so a laptop asleep for minutes doesn't look like a gone engine, and an engine that just stopped doesn't look live. A live file from an older engine, with no pid, still counts while it was written within a minute of now.

## 14.0.0-alpha.34

### Patch Changes

- b5d7f99: Spec: faster gates: warm builds for new ticket worktrees, and tests by path at ticket gates ([#720](https://github.com/asibilia/luca-framework/issues/720))
- 91d9c0f: Spec: a calibration table in luca models: how often Clef is right per job and confidence band, with a suggested bar ([#723](https://github.com/asibilia/luca-framework/issues/723))

## 14.0.0-alpha.33

### Patch Changes

- 98c1e45: A join with nothing left to replay (the ticket's change is already on the run branch) now succeeds as a join that adds nothing, instead of failing with `git cherry-pick`'s usage text and leaving the ticket stuck (#716).

## 14.0.0-alpha.32

### Patch Changes

- ec3c005: Spec: a watcher agent keeps a run moving, retrying routine stucks itself, and only calls you for serious ones ([#702](https://github.com/asibilia/luca-framework/issues/702))

## 14.0.0-alpha.31

### Patch Changes

- 820eb5b: Fix the luca-retro skill's frontmatter so it is valid YAML.

## 14.0.0-alpha.30

### Patch Changes

- ceead3a: Accept Claude Ultra plans in the account check. Before, every agent launch on an Ultra plan was refused with "no Claude subscription (subscriptionType=Claude Ultra)".

## 14.0.0-alpha.29

### Patch Changes

- 33a138e: Spec: the board follows every run, however it was started, and a GitHub network blip doesn't end a run ([#701](https://github.com/asibilia/luca-framework/issues/701))

## 14.0.0-alpha.28

### Patch Changes

- d84535f: Spec: make Clef's picks measurable: score every effort answer, flag Opus-only floors, a 0.5 bar and a trial share ([#696](https://github.com/asibilia/luca-framework/issues/696))

## 14.0.0-alpha.27

### Patch Changes

- 0ab41ff: Spec: retro fixes from the SwiftUI runs: own UI tests at the ticket, rules lens turns, timed-out sessions, refactor bad tests ([#687](https://github.com/asibilia/luca-framework/issues/687))

## 14.0.0-alpha.26

### Patch Changes

- 075d3a4: Spec: /luca-spec-check, a cold read of a spec by three fresh readers before ready-for-agent ([#678](https://github.com/asibilia/luca-framework/issues/678))

## 14.0.0-alpha.25

### Patch Changes

- 30eb873: On macOS, test-writers and implementers may now write the per-user temp folder (the real path of `getconf DARWIN_USER_TEMP_DIR`) inside their sandbox. Foundation stages atomic writes there, not in `$TMPDIR`, so agents' own `swift test` and `xcodebuild` runs failed to rebuild with "unable to write manifest … Operation not permitted". Reviewers and the learner don't get it, and off macOS, or when `getconf` fails, nothing changes.

## 14.0.0-alpha.24

### Minor Changes

- c0fb80a: Spec: per-test results from JUnit files (Swift test support) ([#668](https://github.com/asibilia/luca-framework/issues/668))

## 14.0.0-alpha.23

### Patch Changes

- ec24867: The final review caps a role's failed tries in a row, so a lens that failed once in an early round, then finished, starts a later round with all its tries. The integration lens gets 100 turns and the implementer 150. When a stuck final review ships before its round settled, the PR now lists what the lenses that finished the round found: their open findings, their nits, and the "won't fix" answers they let go. A finding they cleared is no longer listed as open. The implementer that starts a final review fix round is told which slow tests failed, next to its code findings. Stuck comments say "failed tries", not "failed trys".

## 14.0.0-alpha.22

### Minor Changes

- b291821: Spec: effort per role: medium writers, xhigh reviewers and final fixers, low helpers, and Clef's effort picks in shadow mode ([#658](https://github.com/asibilia/luca-framework/issues/658))

## 14.0.0-alpha.21

### Minor Changes

- 272badd: Intake now refuses acceptance criteria about behaviour that doesn't change, since no test can fail first on them ([#653](https://github.com/asibilia/luca-framework/issues/653)). Agents are told to list only new assumptions on a later turn such as a fix round ([#654](https://github.com/asibilia/luca-framework/issues/654)), and to list only real calls the owner might disagree with, not following their instructions, internal names, or how they wrote a test ([#655](https://github.com/asibilia/luca-framework/issues/655)).

## 14.0.0-alpha.20

### Minor Changes

- b3a2b40: Spec: Wave 3: a fresh pass before the PR, budget top-ups, exact text at intake, the repo's rules for writers, and four bug fixes ([#641](https://github.com/asibilia/luca-framework/issues/641))

## 14.0.0-alpha.19

### Minor Changes

- 23edf53: Spec: a board that shows it's alive: live cards, model tags and Clef's picks, waits that say why, and read-only Haiku helpers ([#625](https://github.com/asibilia/luca-framework/issues/625))

### Patch Changes

- 5b737bc: Split the board's `reduce-board.ts`, `board-panel.tsx`, `board-server.ts`, `board-state.ts` and test fixtures, the engine's `claude-launcher.ts`, `gate-runner.ts` and `journal-record.ts`, and seven big test files, so spec #625's tickets have room under the repo's 5,000-token file limit. No behaviour change: every module keeps its exports, and the test count and names are unchanged.

## 14.0.0-alpha.18

### Minor Changes

- 930bea2: Spec: fewer stops from the machine (Wave 2): GitHub retries, test slots, environment failures, one run per repo, findings to the right role ([#589](https://github.com/asibilia/luca-framework/issues/589))

### Patch Changes

- d52eedc: Split `run-modes.ts`, `engine-config.ts`, `decide-build.ts`, `role-prompts.ts`, `decide-final-review.ts` and the board's `board-vocabulary.ts`, four big test files, the board README and two engine docs pages, so spec #589's tickets have room under the repo's 5,000-token file limit. No behaviour change: every module keeps its exports, and the test count and names are unchanged.

## 14.0.0-alpha.17

### Minor Changes

- f369dc7: Spec: the decision model picks each agent's model (model floors, Opus reviewers, a findings score) ([#599](https://github.com/asibilia/luca-framework/issues/599))

### Patch Changes

- 3b246bb: Split `claude-launcher.ts`, `git-adapter.ts` and the build test fixtures, and seven big test files, so each is under the repo's 5,000-token file limit. No behaviour change: every module keeps its exports, and the test count and names are unchanged.

## 14.0.0-alpha.16

### Patch Changes

- b4bebd0: Spec: room for Wave 2 — split the big files Wave 2 touches, and a feature map folder ([#588](https://github.com/asibilia/luca-framework/issues/588))

## 14.0.0-alpha.15

### Minor Changes

- 32f0028: An improved testing system (#584):

  - **Slow tests.** A repo can name its slow tests in `checks.slow_test`. Each ticket runs only the fast tests (plus any slow test files the ticket adds or changes), and the final review runs the slow ones (#567).
  - **Speed limit.** `test_case_timeout_ms` limits how long one fast test may take (#580).
  - **Timings.** The journal records each gate check's time, the prepare wait, and each test's time and `expect()` count (#518).
  - **Honest new tests.** The red check refuses more than 3 tests per criterion and any new test the map doesn't name. A mapped test that runs no `expect()` goes back to a fresh test-writer (#581). In a test file that loaded, only a test that ran counts as new, so a `test(` inside a fixture string is not one.
  - **Feature map.** `feature_map` names a markdown file listing each feature and its test files, and the red check refuses a new test file it doesn't list. It must be a file inside the repo (#583).

## 14.0.0-alpha.14

### Patch Changes

- 78e24c4: Spec: fewer false stops (Wave 1): reviewers, docs, Clef choices, seq citations, board states ([#552](https://github.com/asibilia/luca-framework/issues/552))

## 14.0.0-alpha.13

### Patch Changes

- b0a59a5: A repo can give its test commands longer than 5 minutes with `test_timeout_ms` in `.luca/config.json` (#542). Every run of a test command uses it (baseline, red check, already-done check, gates), for both `bun` and `pass_fail` commands; types and lint keep 5 minutes. A test command that runs out of time says so and names `test_timeout_ms`, and a resume picks up a new value.

## 14.0.0-alpha.12

### Patch Changes

- 58fbb72: Shadow mode now asks Cloudflare's Clef instead of Jev (#534). Jev never answered in a board-started run, because its key had no place to live (#522).

  The engine reads Clef's credentials from Luca's own env file, `~/.config/luca/.env` (or `$XDG_CONFIG_HOME/luca/.env`), the same for runs the board starts and runs started in a terminal. It never reads a repo's `.env`. To turn it on, put this in that file:

  ```
  CLOUDFLARE_ACCOUNT_ID=your-account-id
  CLOUDFLARE_API_TOKEN=your-workers-ai-token
  ```

  - With no credentials, the decision model is off for the run: one line and one `decision_model_off` record at the start, and no asks (no more flood of `jev_failed`).
  - If Cloudflare turns the token down, that ask is journaled as `rejected`, the decision model turns off, and the run asks nothing more.
  - `luca doctor` has a new "Decision model" check: OK when Clef is set up, else a warning naming the file and the keys to add. It never shows the token.
  - `decision_model.model` in `.luca/config.json` picks `@cf/cloudflare/clef` (the default) or `@cf/cloudflare/clef-flash`.
  - The journal keeps the `jev_asked`, `jev_answered`, and `jev_failed` kinds, now with the model's name, so old journals still read. The board shows `decision_model_off` as one quiet line.

## 14.0.0-alpha.11

### Patch Changes

- d9946f8: `/luca-unstick` finds a repo's runs from a worktree or a subfolder, not only from the main checkout. It and `/luca-retro` now look up the repo the same way, by its main checkout, with symlinks followed (such as `/tmp` and `/private/tmp` on macOS).
- 0f33b6d: `luca upgrade` now finishes on the version it just installed: after `bun add -g`, the new install reloads the board, copies Luca's skills, and runs the checks with its own code, so a skill that's new in the release (like `/luca-retro` was) gets installed. The skill list now comes from the install's `skills/` folder, not a list in the code. An older version without this (such as `luca upgrade --to` an earlier one) still finishes, the old way (#529).

## 14.0.0-alpha.10

### Patch Changes

- 575f6d6: New `/luca-retro` skill, installed by `luca init` and `luca upgrade`: after a run, it reads the journal, ranks what went wrong, and suggests a check, a rule, or a deletion for each, not a code change. It opens an issue for each one you pick, after you confirm (#514).
- f88b183: The run's PR now starts with a Summary picture and a Merge Danger from the final review's integration lens, and Evidence from the journal that each ticket's new tests failed first and pass now (#513).

## 14.0.0-alpha.9

### Patch Changes

- a9a7e02: The domain-words file is now `GLOSSARY.md` (was `CONTEXT.md`), the name Matt Pocock's skills v1.3 look for. Docs and comments point to the new name; no behaviour change.

## 14.0.0-alpha.8

### Patch Changes

- 156f004: Undoing a stuck ticket's join never rewinds the run branch over other work (#519). No ticket joins while a stuck ticket's join is still on the run branch. An undo that takes later joins with it clears those tickets' joins too, so they join again instead of being undone a second time. An undo that would rewind over other work is refused: the run branch is left alone and the ticket is stuck (`undo_refused`). A ticket already joining finishes its join before a retried ticket joins.

## 14.0.0-alpha.7

### Patch Changes

- 2b6686a: A resumed run now reads the repo's `.luca/config.json` again and takes its new `prepare`, `prepare_timeout_ms`, and `prepare_concurrency`; every other field, such as `checks`, stays as the run started with it. A config it can't use is noted in the journal and on the board, and the run goes on with its own (#516).

## 14.0.0-alpha.6

### Patch Changes

- 09716cc: Spec: fewer false stops, and a PR that always opens ([#510](https://github.com/asibilia/luca-framework/issues/510))

## 14.0.0-alpha.5

### Patch Changes

- bdfc285: New `/luca-unstick` skill, installed by `luca init` and `luca upgrade`: it explains why a run is stuck, fixes what it safely can, and posts the reply for you after you confirm (#504).

## 14.0.0-alpha.4

### Patch Changes

- befad59: A spec can hold tickets for a person: `ready-for-human` tickets, and the tickets that wait on them, are left out of the run instead of refusing it (#499).
- befad59: A refusal no longer crashes when the repo lacks a label: the engine creates it, and a labeling failure can't stop the refusal (#500).

## 14.0.0-alpha.3

### Patch Changes

- 4bd296d: The engine checks a test-writer's "already done" evidence (the commits are on the base, the named tests exist and pass) before counting a ticket as done (#495).
- 4bd296d: A crashed run whose engine is gone no longer blocks `luca upgrade` (#491), and `/luca-run resume <run id>` picks a run back up with the board attached (#493).
- 4bd296d: Prepare runs one at a time by default (`prepare_concurrency`) (#492), a commit with nothing left to commit no longer crashes the run (#494), and prepare's files from before an upgrade aren't committed (#496).
- 4bd296d: When a rebase makes a ticket's tests wrong, the test-writer gets a turn to update them instead of the ticket getting stuck (#489), and a stuck bad test keeps the implementer's reason (#490).

## 14.0.0-alpha.2

### Patch Changes

- a2837cf: A ticket whose work is already on the base branch counts as done, not stuck, and the board shows it calmly. The PR names the spec's open tickets that weren't in the run (#484).
- a2837cf: Files the prepare command makes stay out of the ticket's changes, and an odd path in a worktree (like a symlinked folder) no longer crashes the run (#486).
- a2837cf: The prepare command gets its own time limit (30 minutes by default, `prepare_timeout_ms` in `.luca/config.json`), and a command that times out is stopped with everything it started (#485).

## 14.0.0-alpha.1

### Patch Changes

- 8a58510: Spec: Luca v14 fixes: no empty changesets, board version, init sets up the repo ([#480](https://github.com/asibilia/luca-framework/issues/480))
