# @alecsibilia/luca

Luca turns a spec on GitHub Issues into a reviewed pull request. A run takes the spec's tickets through the engine, plain code that picks every next step, while Claude agents write the tests and the code and a fresh reviewer checks each ticket. The board shows the run live in Paseo.

This is Luca v14, in alpha. Old Luca (v13) is still on npm; see [Coming from v13](#coming-from-v13).

## What you need

- macOS
- the Paseo desktop app, 0.9.1 or newer
- Claude Code 2.1.280 or newer, signed in with a Claude **Pro or Max** plan (not the Free plan, and not an API key)
- [Bun](https://bun.sh)
- git
- the GitHub CLI, `gh`, signed in (`gh auth login`)
- GitHub Issues as your repo's tracker

## First run

1. Install Luca:

   ```bash
   bun add -g @alecsibilia/luca
   ```

   While v14 is in alpha, npm's `latest` is still v13, so install `@alecsibilia/luca@alpha` for now.

2. Set up this computer and your repo, once, from inside your repo:

   ```bash
   luca init
   ```

   Run inside a git repo, `luca init` sets up this computer, then runs `luca setup` to set up that repo too. Run outside a repo, it sets up only this computer. For another repo later, run `luca setup` from inside it.

3. Check what `luca setup` wrote to `.luca/config.json`. It names your repo's GitHub name (like `tmnb`) as its memory vault in `muninn.vault`; change it if you want another.

4. In Claude Code, in your repo, run `/setup-matt-pocock-skills` so the planning skills know your repo.
5. Write a spec with `/to-spec`, then split it into tickets with `/to-tickets`. Before you add `ready-for-agent`, type `/luca-spec-check <spec number>` in Claude Code: three fresh readers give the spec a cold read and list what an agent would have to guess.
6. In a Paseo chat, type `/luca-run <spec number>`. The board shows the run in the side panel, and the run ends in one pull request.

If a ticket gets stuck, Luca comments on the spec and waits for your one-word reply. Type `/luca-unstick` in Claude Code or a Paseo chat, in the repo: it reads why, says what to do, and posts the reply once you say yes.

After a run, type `/luca-retro` the same way to look back on it: it reads the run's journal, ranks what went wrong, and suggests a check, a rule, or a deletion for each, not a code change. It opens an issue for each one you pick, once you say yes.

To get any pull request ready for review, in any repo, type `/luca-pr-prep [PR number or URL]`: it writes the PR's story, a guide that walks a reviewer through the change in call order, with the why, the proof, and the blast radius of each changed region. In your own repos it posts the story on the PR and adds the `review-ready` label; in anyone else's it saves the story on your computer and posts nothing.

Once a PR has been reviewed, type `/luca-pr-address [PR number or URL]`: it reads every review comment and check alert, fixes what was asked or asks you a question, replies on each thread, runs the repo's checks, pushes, and brings the story up to date. It never declines one of your own comments, and it never merges.

## Commands

| Command | What it does |
| ------- | ------------ |
| `luca init` | Sets up this computer, once (safe to run again): MuninnDB and its Claude Code entry, the board in Paseo with its engine and Bun paths, the planning skills (`to-spec`, `to-tickets`, `setup-matt-pocock-skills`, `grilling`, `domain-modeling`), and Luca's own `/luca-unstick`, `/luca-retro` and `/luca-spec-check` skills. It asks before turning on Paseo's plugins, and leaves skills you already have alone (it only replaces its own). `--skip-skills` skips the planning skills. Inside a git repo, it then runs `luca setup` for that repo. |
| `luca setup` | Gets the repo in this folder ready: the labels a run needs (and the `release:*` labels when the repo uses changesets), `.luca/config.json` (a new one gets the repo's GitHub name as its vault; an existing vault is kept), and a check of GitHub sub-issues and dependencies. `--base <branch>` names the base branch. |
| `luca doctor` | Checks this computer, this repo when you're in one, and what v13 left behind. Each problem comes with its exact fix. `luca doctor --fix` fixes what's safe without asking: it never deletes (v13 files go to a dated backup folder) and never commits, and it lists the repo files to commit. |
| `luca upgrade` | Moves to the newest Luca on your channel: `alpha` stays on `alpha`, and it never goes back to v13. It refuses while any run is going (stuck runs and limit waits count) and lists them. A run that crashed, with no engine running it, doesn't stop it: upgrade says how to resume it on the new version. Then the version it just installed finishes the job with its own code: it reloads the board, copies its skills (every one it ships, new ones included), and says when to run `/reload-skills`. |
| `luca check` | Runs the checks in this repo's `.luca/config.json` (test, slow_test, types, lint), the same way Luca's gates and this repo's `gate.yml` workflow do, and prints a short summary. `--only lint,types` runs just those; `--skip-slow` leaves out the slow tests. Exits 1 if any check failed. For a repo's `pre-push` hook: `{ [ "$LUCA_SKIP_HOOKS" = 1 ] || [ -n "$CI" ]; } && exit 0`, `unset $(git rev-parse --local-env-vars)`, then `exec luca check --skip-slow`. Checks run without git's repo-local variables (`GIT_DIR` and the rest) either way. Luca sets `LUCA_SKIP_HOOKS=1` in its runs, which already run these checks; CI has its own gate. Full hook and `prepare` setup: `docs/setup.md` in the engine. |
| `luca upgrade --to <version>` | Installs that exact version, an older one too, to go back when a version breaks. |

`init`, `setup`, and `upgrade` end with their part of `luca doctor`'s checks.

## Memory

Luca's runs remember what they learn with MuninnDB. `luca init` installs and starts it, adds it to Claude Code as the user-scope `muninn` server, and adds a login item that starts it again after a reboot.

If you run MuninnDB your own way, or want no memory, skip that step:

```bash
luca init --skip-muninndb
```

A run with no `muninn` server in Claude Code has memory off, and `luca doctor` warns "memory off" rather than failing.

## Coming from v13

v14 is a new Luca: `/lu`, `/luca-init`, v13's skills, agents, commands, hooks, and status line are gone. Matt Pocock's skills do the planning, and `/luca-run` does the building. Run `luca doctor --fix` to move what v13 left behind to a backup folder. See the [migration guide](https://github.com/asibilia/luca-framework/blob/main/docs/migrating-to-v14.md).

To stay on v13, don't install v14: v13 stays on npm. One computer holds one global `luca`.

## For maintainers

### Releasing

This package is released with changesets and the [`release.yml`](https://github.com/asibilia/luca-framework/blob/main/.github/workflows/release.yml) workflow. The repo is in changesets' pre mode `alpha`, so only `14.0.0-alpha.N` versions go out, under npm's `alpha` tag, and `latest` stays on `13.0.1`.

1. Merge a PR with a changeset (`bunx changeset`). On the push to `main`, the workflow opens or updates the Version PR, "chore(release): version packages (...)". This package, `@luca/engine`, and `@luca/board` are one `fixed` group in `.changeset/config.json`: this package ships the engine's and board's files without depending on them, so a changeset that names only the private engine or board (as the engine's own changesets on its runs' PRs do) still bumps this package.
2. The Version PR is opened by the bot, so its checks don't start on their own: on the PR, click **Approve workflows to run**.
3. Merge the Version PR. The workflow sees no pending changesets and a version that isn't on npm yet, so it publishes: the gate's checks, `bun pm pack`, an install of the tarball with `luca-run --demo`, a guard that fails unless the version is `-alpha.N`, `npm publish --tag alpha` over npm trusted publishing (no token), and a GitHub release marked as a prerelease.

Switch on `latest` later, after a real `tmnb` run works, with one reviewed PR that runs `changeset pre exit` and changes the `-alpha.N` guard (and the `--tag alpha`) in `release.yml` together.

### What's in the package

This is the one package that goes to npm. It's TypeScript source with no build and no bundle, because the engine only runs on Bun. It has two commands: `luca`, for people, and `luca-run`, the engine, which the board starts. At pack time it copies in:

| Folder | What it is |
| ------ | ---------- |
| `engine/` | The engine's source, from [`packages/engine/src`](../engine/src). Both bins point into it. |
| `board/` | The board plugin's folder, from [`packages/board`](../board): `paseo-plugin.json`, its entry points, its client, server, and shared code, and its own `package.json`, so Paseo can install it as a folder source. |
| `skills/` | Luca's own Claude Code skills, such as `luca-unstick`, `luca-retro`, `luca-spec-check`, `luca-pr-prep` and `luca-pr-address`, from [`packages/engine/skills`](../engine/skills). `luca init` and `luca upgrade` copy every folder in it with a `SKILL.md` to `~/.claude/skills`. |
| `agents/` | Luca's own Claude Code subagents, such as the product advocate `luca-product-advocate`, from [`packages/engine/agents`](../engine/agents). `luca init` and `luca upgrade` copy each `<name>.md` to `~/.claude/agents`. |
| `LICENSE` | The repo's license. |

Test files and test helpers stay out. The engine and the board stay private workspace packages, and this package lists every package they import at runtime as its own dependency.

### Pack it

Pack it with Bun, from this folder:

```bash
bun pm pack
```

`bun pm pack` runs the `prepack` script ([`scripts/copy-sources.ts`](scripts/copy-sources.ts)), which copies the engine and the board in, then packs, then runs `postpack`, which removes the copies again.

`bun pm pack` leaves out every `bunfig.toml` by default, even one named in `files`. The engine needs its own `cli/bunfig.toml`, because the board starts it with `--config` pointing there. So the script writes an `.npmignore` into `engine/` that puts it back.

It must be packed with Bun. The manifest uses the workspace's `catalog:` and `workspace:` versions, and `bun pm pack` turns them into real versions in the packed `package.json`. A plain `npm pack` ships them unchanged, and an install from that tarball fails. Publish the tarball Bun made:

```bash
npm publish <tarball> --tag alpha
```

npm does the publishing because Bun can't publish over npm's trusted publishing (OIDC) yet.

## License

Apache License 2.0. See [LICENSE](https://github.com/asibilia/luca-framework/blob/main/LICENSE).
