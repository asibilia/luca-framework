# @luca/ui-kit-demo

## 0.0.1-alpha.7

### Patch Changes

- Updated dependencies [0f698b3]
  - @alecsibilia/ui-kit@0.1.0-alpha.7

## 0.0.1-alpha.6

### Patch Changes

- Updated dependencies [3cab928]
- Updated dependencies [7adbe13]
  - @alecsibilia/ui-kit@0.1.0-alpha.6

## 0.0.1-alpha.5

### Patch Changes

- 154e0e6: Spec: UI kit gaps for the HeartGold website ([#873](https://github.com/asibilia/luca-framework/issues/873))
- Updated dependencies [154e0e6]
  - @alecsibilia/ui-kit@0.1.0-alpha.5

## 0.0.1-alpha.4

### Patch Changes

- ade4feb: Spec: UI kit gaps for the armory move ([#852](https://github.com/asibilia/luca-framework/issues/852))
- 876ad16: Fix the final review's nits from spec [#852](https://github.com/asibilia/luca-framework/issues/852): `ui-kit prerender` rejects an app `_headers` that detaches the CSP (`! Content-Security-Policy`) and finds worker scripts only in `src/browser-tasks/`; the `_headers` checks move out of `/worker` into the build step; `Disclosure` takes a `focusId`; `happy-dom` moves to 20.0.11; `interactive-only-in-islands` gives `<Dialog>` its own message; plus small dedupes and doc fixes.
- Updated dependencies [aff045d]
- Updated dependencies [ade4feb]
- Updated dependencies [876ad16]
  - @alecsibilia/ui-kit@0.1.0-alpha.4

## 0.0.1-alpha.3

### Patch Changes

- 80ad5f7: The kit's guides now ship in the package, in `docs/` (they moved from the repo's `docs/guides/` to `packages/ui-kit/docs/`), with the UI kit advocate: a Claude Code subagent (`agents/ui-kit-advocate.md`) that reviews a plan against the kit and says what to do instead, reading the README and guides fresh from `node_modules/@alecsibilia/ui-kit/` each run. `ui-kit advocate install [--force]` copies it into the app's `.claude/agents/`.
- Updated dependencies [80ad5f7]
  - @alecsibilia/ui-kit@0.1.0-alpha.3

## 0.0.1-alpha.2

### Patch Changes

- Updated dependencies [201a13b]
  - @alecsibilia/ui-kit@0.1.0-alpha.2

## 0.0.1-alpha.1

### Patch Changes

- b994db9: The UI kit's public functions now take one object argument instead of positional arguments (luca's coding standard), for example `hrefFor({ table, route })`, `navigate({ href, replace })`, `createQueryRegistry({ id, queries })`, `ctx.mutate({ mutation, input, toMessage })` and `runRead({ policy, program })`. Key names are the old parameter names. Kept positional on purpose: `update`-shaped functions (`updateRouter(model, msg)`), `story(update, init)`, `matchTag(value, handlers)`, callbacks whose shape a platform fixes (Solid's `handleNoJS`, the Worker route), and single-argument functions. The lint plugin's `no-public-cache-with-session`, `live-room-authorize` and `no-hardcoded-route-strings` rules read the new call shapes.
  
  Migration: wrap the arguments in an object named after the parameters, e.g. `roomRef(LIVE_ROOMS, 'plan', id)` becomes `roomRef({ decl: LIVE_ROOMS, type: 'plan', key: id })`, and `every(1000, toMessage, { key })` becomes `every({ ms: 1000, toMessage, key })` (trailing option objects are spread into the one object). The PR lists every changed signature.
- Updated dependencies [bd22a9f]
- Updated dependencies [b9d8ab2]
- Updated dependencies [b994db9]
  - @alecsibilia/ui-kit@0.1.0-alpha.1

## 0.0.1-alpha.0

### Patch Changes

- Updated dependencies [7def564]
  - @alecsibilia/ui-kit@0.1.0-alpha.0
