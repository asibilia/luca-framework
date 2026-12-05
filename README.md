# Luca Framework

Luca turns planned work into a reviewed pull request by running a team of AI agents under strict, code-driven control.

You write a **spec** (one feature: the problem, the solution, and how it will be tested) and split it into **tickets**. A **run** takes the spec's tickets through the **engine**: plain code that picks every next step. Agents write the tests, then the code, and a fresh reviewer checks each ticket. The engine runs its own **gates** (tests, type checks, lint) before the run moves on. Finished tickets join one **run branch**, a **final review** looks at the whole branch, and the run ends in one pull request. Everything that happens is written to the run's **journal**, and the **board** shows the run live in Paseo. The domain words are defined in [GLOSSARY.md](GLOSSARY.md).

## Packages

| Package | What it is |
| ------- | ---------- |
| [`packages/engine`](packages/engine/README.md) | The engine (`@luca/engine`). It drives a run of one spec with Claude agents, keeps the journal, and has the `luca-run` command line. |
| [`packages/luca`](packages/luca/README.md) | `@alecsibilia/luca`, the one package on npm: the engine and the board, with the `luca` command. Its README is what npm shows. |
| [`packages/board`](packages/board/README.md) | The board, the Paseo plugin `luca-board`. Type `/luca-run <spec>` in a Paseo chat to start a run and watch it in the side panel and the chat. |

## Start a run

Install `@alecsibilia/luca`, run `luca init` inside your repo (it sets up the computer, then the repo), then type `/luca-run <spec number>` in a Paseo chat (or `/luca-run demo` for a practice run with no GitHub and no models). See [What you need and the first run](packages/luca/README.md#what-you-need).

From the command line:

```bash
bun packages/engine/src/cli/luca-run.ts --spec <n> [--repo <path>]
bun packages/engine/src/cli/luca-run.ts --demo
bun packages/engine/src/cli/luca-run.ts --resume <run-id>
```

See [The command line: `luca-run`](packages/engine/docs/board-and-command-line.md#the-command-line-luca-run) for every flag.

## Develop

Bun is required.

```bash
bun install                                  # Install dependencies
bunx --bun tsc --noEmit                      # Type check (leaves out packages/board)
bunx --bun tsc --noEmit -p packages/board    # Type check the board
bun test packages                            # Run the tests
bun run lint                                 # Lint (oxlint) and check the format (oxfmt)
bun run lint:fix                             # Fix what the lint can, then format
```

These are the engine's own gates for this repo, set in [`.luca/config.json`](.luca/config.json) along with the test file patterns, the rule files, and the memory vault.

## Release (maintainers)

`@alecsibilia/luca` ([`packages/luca`](packages/luca/README.md)) is released with changesets and the [`release.yml`](.github/workflows/release.yml) workflow, in changesets' pre mode `alpha`. Every run uses the installed version, including runs on this repo. See [For maintainers](packages/luca/README.md#for-maintainers) for the Version PR, the `-alpha.N` guard, and the one reviewed PR that later switches on `latest`.

## Documentation

- [GLOSSARY.md](GLOSSARY.md): the domain words
- [docs/README.md](docs/README.md): the docs index
- [AGENTS.md](AGENTS.md): instructions for AI coding agents working on this repo
- [docs/guides/coding-standards.md](docs/guides/coding-standards.md): coding standards

## Old Luca

Old Luca (the `luca` CLI, the `luca-*` packages, the `/lu` pipeline, and their docs) has been deleted. Its last code and docs are at the tag `old-luca-final`. To read a file from it, run `git show old-luca-final:<path>`.

## License

Apache License 2.0. See [LICENSE](LICENSE).
