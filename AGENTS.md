# AGENTS.md

> Universal instructions for AI coding agents working on this repository.

## This repo

- **Old Luca (v13) is gone.** Its CLI and packages (`luca-cli`, `luca-core`, `luca-tools`, `luca-code`, and v13's `packages/luca` umbrella) have been deleted, along with its release workflow and changesets. The last old-Luca code is at the tag `old-luca-final`. To read or copy from it, run `git show old-luca-final:<path>`, or check the tag out in a separate worktree.
- **New work goes in `packages/engine`** (the engine and the `luca` command) and `packages/board` (the Paseo board plugin). Both are private.
- **The UI kit** is `packages/ui-kit` (`@alecsibilia/ui-kit`, publishable: Solid 2 + Effect 4 apps on Cloudflare Workers, one folder per subpath under `src/`), `packages/oxlint-plugin-ui-kit` (`@alecsibilia/oxlint-plugin-ui-kit`, its lint rules, `ui-kit/*`) — one `fixed` changeset group of their own — and `packages/ui-kit/examples/demo` (private: the demo app, laid out layer-first, ignored by changesets). Start with `packages/ui-kit/README.md` and the `packages/ui-kit/docs/ui-kit-*.md` guides. Each has its own type check (`-p packages/ui-kit`, `-p packages/ui-kit/examples/demo`, `-p packages/oxlint-plugin-ui-kit`); the demo's lint config extends the plugin's preset (`packages/ui-kit/examples/demo/.oxlintrc.json`); `bun run lint` also runs the kit's structure check (`packages/ui-kit/scripts/check-structure.ts`).
- **`packages/luca` is v14's publish package**, `@alecsibilia/luca` on npm. It holds no source of its own: at pack time it copies in the engine's source and the board's folder (`packages/luca/scripts/copy-sources.ts`). It's released with changesets and `.github/workflows/release.yml`.
- **Changesets are back, fresh**, in pre mode `alpha` (`.changeset/`). A PR that changes a package needs a changeset (`bunx changeset`). `@alecsibilia/luca`, `@luca/engine`, and `@luca/board` are one `fixed` group, so a changeset for the private engine or board bumps the published package too (it ships their files but doesn't depend on them). The gate (`.github/workflows/gate.yml`, the PR check, on Linux, with Bun pinned in `.bun-version`; it skips draft PRs) runs the checks in `.luca/config.json` (`bun scripts/run-checks.ts`, the same code as `luca check`), packs the publish package (`bun packages/luca/scripts/check-pack.ts`), and runs `changeset status`.
- **Read these before you build.** `GLOSSARY.md` has the domain words. The plan is the wayfinder map, issue #325, "Map: Luca v1 on Paseo + Claude Code".
- `.luca/config.json` is the engine's config: check commands, test file patterns, test setup files, rule files, and `muninn.vault` (the project's memory vault; memory tooling reads it at that path). Old Luca's data that used to live in `.luca/` is at the tag `old-luca-final`.

## Setup

- Bun is required. The repo uses `bun.lock` and `bunfig.toml`. If Bun is missing, install it with `curl -fsSL https://bun.sh/install | bash`.
- Use Bun instead of Node.js, npm, yarn, or pnpm: `bun <file>`, `bun install`, `bun run <script>`. Bun loads `.env` by itself, so don't use dotenv.
- No `.env` is needed. The repo's checks, tests and scripts need no secrets.
- The owner's dev secrets (MuninnDB and TypeSafe keys) live in a 1Password Environment, not in a plaintext `.env`. To run a command with them, use `bun run secrets <command>` (it runs `op run --environment=<id> -- <command>`; the ID is in the root `package.json`). It needs the 1Password CLI, `op`. Bun can't read 1Password's mounted `.env` files, so use `op run`, not a mount.

| Action | Command |
| ------ | ------- |
| Install deps | `bun install` |
| Type check (TypeScript 7) | `bunx --bun tsc --noEmit` (plus `-p packages/board`, `-p packages/ui-kit`, `-p packages/ui-kit/examples/demo`, `-p packages/oxlint-plugin-ui-kit`; all are in `.luca/config.json`'s `types`) |
| Lint (oxlint, the format check, the file size and private path checks) | `bun run lint` |
| Fix what the lint and the formatter can | `bun run lint:fix` |
| Format (oxfmt, which also sorts imports) | `bun run format` |
| Interactive conventional commit | `bun run commit` |

## Intent-First Response

Before responding to a request, consider what the user **actually needs**, not just what they literally asked. Then provide the best possible answer for that underlying need.

**When to surface follow-up questions:** Not every response needs them. Use this checklist:

| Signal                                                                                       | Action                                                                                         |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Request is ambiguous or underspecified                                                       | Ask clarifying questions **before** acting                                                     |
| Multiple valid approaches exist with meaningful trade-offs                                   | Present the chosen approach, note alternatives, suggest questions that would refine the choice |
| The request hints at a deeper problem (e.g., asking for a workaround when a root fix exists) | Address both the literal ask and the underlying issue; suggest follow-ups to confirm direction |
| Request is clear and straightforward                                                         | Just answer it — no follow-up questions needed                                                 |

**Format when follow-ups apply:** Append a short "Questions to go deeper" section (2-4 questions max) at the end of the response. These should help the user explore dimensions they may not have considered — architectural implications, edge cases, alternative approaches, or scope decisions.

**Do not** pad every response with follow-up questions. The goal is signal, not noise.

## Coding Standards

**IMPORTANT**: Read [docs/guides/coding-standards.md](docs/guides/coding-standards.md) for complete rules.

Key patterns:

- Single object argument with destructuring for functions
- `snake_case` for database/API object keys
- `camelCase` for React component props (convert at data boundary)
- Zod schemas with `z.infer<>` for types (never separate interface + schema)
- The UI kit coming into this repo uses Effect Schema for its schemas and Effect `Context.Service` classes for its services, the one place classes are accepted. Zod is luca's schema library (engine, board, walk, the `luca` command): agent SDKs such as the Claude Agent SDK's `tool()` take Zod. Effect Schema is used only in the UI kit and the apps built on it. If a schema ever has to cross between luca and the kit, the two meet at [Standard Schema](https://standardschema.dev), which both implement, and neither side converts.
- No `any` type, no `as` type casting, no `!` assertions
- File names: `kebab-case.ts`
- Formatting is oxfmt with `.oxfmtrc.json` (no semicolons, single quotes, ES5 trailing commas, LF, width 80, 4-space indents) and its import sorting: Node builtins, `bun`, `react`, other packages, `~/` paths, then relative paths, a blank line between groups, A to Z inside each. Lint rules are in `.oxlintrc.json`. Don't format by hand: run `bun run lint:fix`.
- Files stay under 5,000 tokens (bytes / 4, so 20,000 bytes). `bun run lint` and the pre-commit hook enforce it; split by responsibility if you go over. See the Verification section of the coding standards.

## PR Guidelines

1. Run `bunx --bun tsc --noEmit` before committing
2. Use `bun run commit` for interactive conventional commits
   - **Agents: commit non-interactively** (types and scopes from `commit.config.ts`; drop `--dry-run` to commit):
     `bun run commit -- -t chore -s repo -m "bump the toolchain" -b "Why." --trailer "Co-Authored-By: Claude <noreply@anthropic.com>" --dry-run`.
     It exits 1 on a missing or unknown type, scope or subject.
3. Format: `type(scope): #issue description` (lowercase, present tense verb)
4. Branch naming: `{issue_number}--{dash-cased-description}`
5. **No private paths.** This repo is public. In files, commits, PRs, issues and comments, use repo-relative paths only: never an absolute or home-relative local path (`/Users/<name>/...`, `~/...`), a device name, or an account name. In examples and test fixtures, use a placeholder home such as `/Users/me` or `/home/me`. `bun run lint` checks the repo's files (`scripts/check-private-paths.ts`), the gate (`gate.yml`) checks the PR's commit messages, and `.github/workflows/pr-text-check.yml` checks its title and body (again on every edit).
