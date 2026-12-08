# Testing a UI kit app

How an app built on `@alecsibilia/ui-kit` tests its models, programs, live rooms and views. Back to the [kit README](../README.md).

- **Models:** `story(update, init).send(msg).expectModel(...).expectCommands([...])` from `/test`: pure, no DOM, milliseconds. Tests sit next to the code (`src/models/planner.model.test.ts`).
- **Programs:** run with fake Layers; `fakeD1` (real SQLite, the kit's migrations applied), `fakeR2` and `fakeRateLimit` from `/test` stand in for bindings.
- **Live rooms:** `fakeRoom`, `fakeSocket`, `connect` and `yClient` from `/test` drive a room with real SQLite and real Yjs.
- **Kit runtime behavior** (reactivity, hydration ids, fine-grained updates) is tested with probes: a `<name>.probe.ts` that its `<name>.test.ts` runs under `bun --conditions=browser`, since plain `bun test` loads Solid's server build.
- **Views under plain Bun:** the published kit keeps its views as Solid JSX (`.jsx`) for the app's Vite build to compile. Where Bun imports `/view`, `/ui` or a browser-only subpath without Vite (`bun test`, a script), preload the kit's compile step in `bunfig.toml`: `[test]` `preload = ["@alecsibilia/ui-kit/test/solid-preload"]`. It needs `@solidjs/compiler` 2.0.3 and compiles server-side (`ssr`) output, for `.jsx` and `.tsx`.
- **Views, server markup:** `renderHtml({ view, state })` from `/test` renders a view as the server does, under plain `bun test` (with the preload above), and returns `html` and `getByRole(role, name)`. This is the "what the server would send" check.
- **Views, behavior:** a view probe, `<name>.view.probe.tsx` beside the view, calls `renderView({ view, state })` from `@alecsibilia/ui-kit/test/view`, drives it with `click`, `type` and `choose`, and prints what it saw as JSON (`sent` lists the Messages the view sent, in order). Its `<name>.test.ts` runs it with `runViewProbe({ probe })` from `/test`, which spawns `bun --conditions=browser --preload @alecsibilia/ui-kit/test/dom-preload <probe>` and returns the parsed JSON. The preload compiles Solid's browser output and installs `happy-dom`, an optional peer dependency: add `happy-dom` 20.0.0 to an app with view probes.
- **Find elements by role and accessible name only** (`getByRole('button', 'Add one')`, and the same pair for `click`, `type` and `choose`), so every view test also checks accessibility. A query with no match, or more than one, fails with a message naming the role and name. `ui-kit feature <name> --add` scaffolds a `renderHtml` test and a view probe with its `runViewProbe` test beside the model test.
- **Type-level rules** (closed JSX, typed island props and room refs) are `*.check.tsx` files checked by `tsc`.
- **Build and workerd checks** are `*.e2e.test.ts` (the repo's `slow_test`).
