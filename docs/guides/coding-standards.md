# Luca Framework Coding Standards

> **Version:** 3.1.0
> **Last Updated:** 2026-12-05
> **Status:** Active

This document defines the coding standards and patterns for the Luca Framework codebase. All contributors and AI-generated code must follow these conventions.

---

## Table of Contents

1. [Overview](#overview)
2. [Naming & Structure](#naming--structure)
3. [Functions API](#functions-api)
4. [Types & Validation](#types--validation)
5. [Collections](#collections)
6. [Testing](#testing)
7. [Verification](#verification)
8. [Commit Conventions](#commit-conventions)
9. [Quick-Start Checklist](#quick-start-checklist)

---

## Overview

Luca Framework is a **TypeScript monorepo** using **Bun** as the runtime. Its Luca packages are `packages/engine` (the engine that drives a run, and the `luca` command) and `packages/board` (the Paseo plugin `luca-board`), both private, and `packages/luca`, the publish package `@alecsibilia/luca` that copies in the engine's source and the board's folder at pack time. The UI kit is `packages/ui-kit` (`@alecsibilia/ui-kit`), `packages/oxlint-plugin-ui-kit` and the private `packages/ui-kit/examples/demo`; its own conventions (Effect Schema, Effect `Context.Service` classes, Solid, layer-first apps) are in the `packages/ui-kit/docs/ui-kit-*.md` guides. It follows strict patterns for consistency, type safety, and maintainability.

### Tech Stack

| Layer       | Technology                                     |
| ----------- | ---------------------------------------------- |
| Runtime     | Bun                                            |
| Language    | TypeScript 7 (strict mode)                     |
| Validation  | Zod                                            |
| Collections | Native array methods; Lodash per function      |
| Tests       | `bun test`                                     |
| Lint        | oxlint                                         |
| Format      | oxfmt (also sorts imports)                     |

### Key Commands

```bash
bun install                                  # Install dependencies
bunx --bun tsc --noEmit                      # Type check (leaves out packages/board)
bunx --bun tsc --noEmit -p packages/board    # Type check the board
bunx --bun tsc --noEmit -p packages/ui-kit   # ...and the UI kit (and -p packages/ui-kit/examples/demo, -p packages/oxlint-plugin-ui-kit)
bun test packages                            # Run the tests
bun run lint                                 # Lint, and check the format
bun run lint:fix                             # Fix what the lint can, then format
```

---

## Naming & Structure

### File Naming: `kebab-case`

All files use `kebab-case` naming.

**DO:**

```
packages/engine/src/journal/journal-record.ts
packages/engine/src/config/engine-config.ts
```

**DON'T:**

```
packages/engine/src/journal/JournalRecord.ts
packages/engine/src/config/engineConfig.ts
```

### Object Keys: `snake_case`

All object keys in types, interfaces, and data structures use `snake_case`.

**DO:**

```typescript
const agentConfig = {
  agent_name: "reviewer",
  description: "Debugging agent",
  tool_list: ["Read", "Write", "Grep"],
};
```

**DON'T:**

```typescript
const agentConfig = {
  agentName: "reviewer", // camelCase - wrong
  toolList: ["Read", "Write"], // camelCase - wrong
};
```

### Variable & Function Names: `camelCase`

Variable and function names use `camelCase`.

```typescript
const agentConfig = { ... }       // camelCase variable
function compileAgent() { }       // camelCase function
```

### Constants: `SCREAMING_SNAKE_CASE`

Constants use `SCREAMING_SNAKE_CASE`.

```typescript
const MAX_CONTEXT_USAGE = 0.5;
const DEFAULT_AGENT_COLOR = "blue";
```

### Directory Structure

```
packages/
  engine/           # The engine (@luca/engine): runs, journal, gates, agents, the luca and luca-run CLIs
    src/            # Modules by area (config, journal, core, gates, agents, guards, ...)
  board/            # The Paseo plugin luca-board (@luca/board)
    shared/         # Zod contracts and plain values only
    server/         # Plugin server side (reducer, rows, registry, launcher)
    client/         # React Native panel
  luca/             # The publish package @alecsibilia/luca: no source of its own
    scripts/        # Pack-time copy of the engine and board, and the pack check
  ui-kit/           # @alecsibilia/ui-kit: one folder per subpath under src/
    examples/demo/  # The kit's demo app (private), layer-first
  oxlint-plugin-ui-kit/  # Its lint rules (ui-kit/*), fixtures and preset
.changeset/         # Changesets, in pre mode alpha
docs/               # Documentation
.luca/config.json   # Engine config: checks, test patterns, rule files, memory vault
GLOSSARY.md         # Domain words
```

Tests live next to the code they test, as `*.test.ts`.

---

## Functions API

### Single Object Argument with Destructuring

Functions accept a single object argument that is destructured, rather than multiple positional arguments.

**DO:**

```typescript
function compileAgent({
  config,
  output_format,
  dry_run = false,
}: {
  config: AgentConfig;
  output_format: "cursor" | "claude";
  dry_run?: boolean;
}) {
  // function logic
}

compileAgent({
  config: myAgent,
  output_format: "cursor",
});
```

**DON'T:**

```typescript
function compileAgent(
  config: AgentConfig,
  outputFormat: string,
  dryRun: boolean = false,
) {
  // ...
}

// Unclear what 'cursor' and 'false' represent
compileAgent(myAgent, "cursor", false);
```

### Functional Patterns (No Classes)

Prefer functional patterns over classes. Use factory functions and plain objects.

**DO:**

```typescript
function createAgent(config: AgentConfig) {
  return {
    ...config,
    toCursorFormat: () => formatForCursor(config),
    toClaudeFormat: () => formatForClaude(config),
  };
}
```

**DON'T:**

```typescript
class Agent {
  constructor(private config: AgentConfig) {}
  toCursorFormat() {
    /* ... */
  }
}
```

---

## Types & Validation

### Zod Schemas as Source of Truth

Use Zod schemas as the single source of truth for both runtime validation and TypeScript types.

Zod is luca's schema library (engine, board, walk, the `luca` command): agent SDKs such as the Claude Agent SDK's `tool()` take Zod. Effect Schema is used only in the UI kit and the apps built on it. If a schema ever has to cross between luca and the kit, the two meet at [Standard Schema](https://standardschema.dev), which both implement, and neither side converts.

**DO:**

```typescript
import { z } from "zod";

const AgentFrontmatterSchema = z.object({
  name: z.string(),
  description: z.string(),
  tools: z.array(z.string()),
  color: z.string().optional(),
});

type AgentFrontmatter = z.infer<typeof AgentFrontmatterSchema>;

function parseConfig(data: unknown): AgentFrontmatter {
  return AgentFrontmatterSchema.parse(data);
}
```

**DON'T:**

```typescript
// Separate interface + schema can drift apart
interface AgentFrontmatter {
  name: string;
  description: string;
  // Forgot tools - now out of sync with schema
}
```

### Avoid `any` Type

Never use `any`. Use `unknown` with type guards or proper typing.

### Avoid Type Casting

Avoid `as` type casting and `!` non-null assertions. Use Zod parsing or optional chaining instead.

---

## Collections

### Native Array Methods First, Lodash Where It Adds Something

Use native array methods (`.map`, `.filter`, `.some`, `.find`, `.flatMap`) for plain transforms. Reach for Lodash when it says something native code can't say as clearly: dropping duplicates, sorting by a key without mutating, grouping, or picking and omitting keys. Import each function on its own, from its own path.

**DO:**

```typescript
import sortBy from 'lodash/sortBy'
import uniq from 'lodash/uniq'

const agentNames = agents.filter((agent) => agent.is_active).map((agent) => agent.name)

const roles = uniq(agents.map((agent) => agent.role))
const byStart = sortBy(tickets, (ticket) => ticket.started_seq)
```

**DON'T:**

```typescript
import { map, filter } from 'lodash' // pulls in all of Lodash
import _ from 'lodash'

const agentNames = map(filter(agents, { is_active: true }), 'name') // native reads as well here

tickets.sort((a, b) => a.started_seq - b.started_seq) // mutates; use sortBy
```

---

## Testing

- **One test per behavior, at the public seam.** A test checks what a caller sees, not private helpers. Mocks only when the spec asks.
- **Fast tests stay fast.** A fast test must finish within this repo's `test_case_timeout_ms`, 2000 ms. A test that builds a practice repo is end-to-end: it lives in a `*.e2e.test.ts` file and runs at the final review (`checks.slow_test`), and in any ticket that adds or changes it.
- **Few tests per criterion.** Write the fewest tests that prove each acceptance criterion: at most 3. Every test you add is mapped to the criterion it checks.
- **Every test checks something.** A test that runs no `expect()` is sent back.
- **Every test file belongs to a feature.** A new test file is listed under its feature on its area's page in `docs/feature-map/`.

---

## Verification

The engine's gates are the checks in `.luca/config.json`: the fast tests (`bun test packages scripts --path-ignore-patterns='**/*.e2e.test.ts'`), the slow tests (`bun test .e2e.test`, run at the final review), the type checks (`bunx --bun tsc --noEmit`, and `-p` for `packages/board`, `packages/ui-kit`, `packages/ui-kit/examples/demo` and `packages/oxlint-plugin-ui-kit`), and the linter (`bun run lint`, which also runs the format check, the file size check, the private path check and the UI kit's structure check). All of them must pass. New behavior comes with tests.

- **Lint and format.** `bun run lint` runs oxlint (`.oxlintrc.json`), then `oxfmt --check` (`.oxfmtrc.json`). The oxlint rules are the ones ESLint ran here before (`@eslint/js` and typescript-eslint recommended, with `no-unused-vars` and `no-explicit-any` as warnings); oxlint's default `unicorn` and `oxc` plugins are off. Formatting and import order are oxfmt's: luca's Prettier options, and imports sorted in the groups ESLint's `import/order` used. `bun run lint:fix` repeats `oxlint --fix` until nothing more is fixed, then runs `oxfmt`. oxlint reads `// eslint-disable-next-line` and `// oxlint-disable-next-line` comments alike.
- **File size.** A file an agent writes stays under 5,000 tokens, counted as bytes / 4 (so no more than 20,000 bytes). The limit is strict: a file that is already over it must be split the next time it changes. Lockfiles (`bun.lock`), changelogs, `.changeset/` files, generated files (`packages/engine/src/doctor/v13-files.json`, and the bundled `packages/engine/skills/luca-pr-prep/scripts/pr-story.js`) and binary files are skipped. `scripts/check-file-size.ts` checks it: in the pre-commit hook (`.githooks/pre-commit`, on after `bun install`) for the staged files, and in `bun run lint` for every file changed on the branch. The failure message says how to split each kind of file.

---

## Commit Conventions

Follow conventional commit format:

```
type(scope): description
```

### Types

| Type       | Use For               |
| ---------- | --------------------- |
| `feat`     | New features          |
| `fix`      | Bug fixes             |
| `docs`     | Documentation changes |
| `refactor` | Code restructuring    |
| `chore`    | Maintenance tasks     |

### Scopes

| Scope    | Use For                               |
| -------- | ------------------------------------- |
| `engine` | `packages/engine` changes             |
| `board`  | `packages/board` changes              |
| `walk`   | `packages/walk` changes (Luca Walk)   |
| `ui-kit` | `packages/ui-kit*` and `packages/oxlint-plugin-ui-kit` |
| `repo`   | Repo-wide changes (docs, config, CI)  |

---

## Quick-Start Checklist

When writing new code, verify:

- [ ] File names use `kebab-case`
- [ ] Object keys use `snake_case`
- [ ] Functions accept single object argument with destructuring
- [ ] Types are inferred from Zod schemas (`z.infer<typeof Schema>`)
- [ ] No `any` types used
- [ ] No `as` type casting or `!` assertions
- [ ] Native array methods for plain transforms; Lodash imported per function (`lodash/<fn>`) where it adds something
- [ ] Functional patterns preferred over classes
- [ ] Tests, both type checks, and lint pass (see [Verification](#verification))
- [ ] Commits follow conventional commit format

---

_This document is the authoritative source for Luca Framework coding standards. All contributions must conform to these patterns._
