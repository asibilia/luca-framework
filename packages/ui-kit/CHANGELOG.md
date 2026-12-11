# @alecsibilia/ui-kit

## 0.1.0-alpha.19

### Patch Changes

- e731dc6: `uiKitWorker` (and `uiKitApp`) now accepts an optional `placement?: Cloudflare.WorkerPlacement | 'none'` prop and defaults to Cloudflare Smart Placement (`{ mode: 'smart' }`) whenever the Worker binds a D1 database (declared in `resources.d1` or passed in `use`), avoiding cross-region round-trips per sequential D1 query. Pass `placement: 'none'` to omit `placement`, or pass an explicit `Cloudflare.WorkerPlacement` object to override.

## 0.1.0-alpha.18

### Patch Changes

- 7be8b37: Design-pass round 4 (#981): add `Strong`, `List`, and `ListItem` parts; `Space` `2xs` (`--ui-space-2xs`); `Header` `media` (`--ui-header-media-gap`) and `--ui-header-eyebrow-leading`; `Card` gap, title size/weight/tracking, and per-tone title tokens; `Notice` `tone="neutral"`; `Disclosure` `marker="start" | "end"` with `--ui-disclosure-marker-end-color`; `StatusDot` per-tone text weight and colour tokens; `Badge` `variant="soft" | "solid"`, centering, `--ui-badge-min-size`, `--ui-badge-font`, and per-tone solid tokens; small button tokens (`--ui-button-sm-*`); `opacity` token kind, `--ui-form-submit-incomplete-opacity`, `FormCodeField` `minlength` and failed-box border tokens, and `FormSubmit` `failedLabel` on `Failed` and `Rejected` statuses (JS and no-JS); `StickyBottomBar` `fill="content" | "full"` omitting empty slots; field hint tokens; `underline` tabs logical padding and `--ui-tabs-underline-gap`; `segmented` tabs `--ui-tabs-segmented-active-font-weight`; `LinkList` optional `href` (plain rows, narrowed `onNavigate`, omitted `<nav>` when all plain, icon `Image` fill/clip); and `BarChart` per-bar `max` plus `stackBelow` narrowed to `variant="stat"`.

## 0.1.0-alpha.17

### Patch Changes

- bd6bf4f: Every app component's `.component.css` is now in the production CSS, so a component only the shell (`src/app.tsx`) renders is styled on every page (#979). A build's client CSS held only what the islands and pages import; the shell runs only on the server, so its components' CSS applied under `vite dev` but never shipped. The Vite plugin now `@import`s every `src/components/**/*.component.css`, then `src/theme.css` (#975), at the end of the kit's `styles.css`, the stylesheet every page links. The CSP is unchanged.

## 0.1.0-alpha.16

### Patch Changes

- eee54a3: An app's `src/theme.css` is now in the production CSS, right after the kit's styles (#975). The Vite plugin `@import`s it at the end of the kit's `styles.css`, so it ships in the same built stylesheet. Before, only `src/document.tsx` imported it, which runs only on the server, so the theme applied under `vite dev` but not in a build, `ui-kit preview` or a deploy. The CSP is unchanged.

## 0.1.0-alpha.15

### Patch Changes

- 665925f: Design pass round 3 (#973): more of each part's look is a token, every default today's look (text, notices, disclosures, field labels and inputs, code boxes, choice tiles, segmented controls, tabs, link lists, links, badges, cards, the header, avatars, status dots, the page's padding, buttons, bar charts and the bottom bar). New props: `Text` `size` and its `danger`, `warning` and `success` variants; `Notice` `icon` and `announce`; `Card tone="muted"`; `Bleed`; `LinkListItem` `badge` and `trailing`; `ChoiceTileOption.span`; `SegmentedControl` `variant="track"`; `hideLabel` and `optional` on every field; `Form` `errorTitle` by error tag. Three icons (`plus`, `minus`, `more-vertical`), a `2xs` breakpoint for one-column choice tiles, counted tabs named "label count", no broken-image icon in Chromium with JS off, and `ui-kit preview --media-origin` for local pictures on a preview, and `--ui-scrollbar-width` / `--ui-scrollbar-strip-width` to hide scrollbars.

## 0.1.0-alpha.14

### Patch Changes

- 9a12ba9: A `default` button with `edge` now colours its whole border on hover, the bottom edge included. Two new tokens set the colours: `--ui-button-default-hover-border` (default `var(--accent)`) and `--ui-button-default-hover-edge` (default `var(--accent-edge)`).
- b434ab1: A part only one app would use is an app component in that app, not a kit part: the rules have the owner's decision of 2026-12-10, and the UI kit advocate tells a plan that asks the kit for one to make an app component instead.

## 0.1.0-alpha.13

### Patch Changes

- 54be8fd: Design-pass follow-ups (#961): `chips` tabs take their colours from `--ui-tabs-chips-*` tokens; a `TabItem` with no `href` renders as an unlinked tab; `Card` gains `tone="warning"` and every tone reads `--ui-card-<tone>-border` and `-bg`; the `NavBar` brand reads `--ui-navbar-brand-size`, `-weight` and `-tracking`; `FormCodeField`'s `maxlength` makes room for a pasted code's separators, with or without groups; `ButtonVariant` gains `dashed`; `Grid` takes `minColumn` `sm` or `lg`; and `BarChart` takes `variant="stat"` with an item's `valueText`, its bars read `--ui-bar-*` tokens; `Link` takes `variant="plain"` (a whole row, no underline, `--ui-link-plain-*` hover and focus); and `Popover` takes `trigger={{ icon }}`, with `label` its accessible name only; and `StatusDot` with a `label` and no words is the dot alone, named by `label`. `Text` reads `--ui-body-size` and the page's line height `--ui-body-leading`. `Page` fills its parent's width (an inline-size container in a flex parent no longer shrinks to its padding), and its side padding reads `--ui-page-padding-inline`. The `primary`, `success` and `danger` button labels read `--ui-button-primary-text`, `--ui-button-success-text` and `--ui-button-danger-text`. A `default` button reads `--ui-button-default-bg`, `-text` and `-border`; an inset `LinkList`'s border width is `--ui-link-list-inset-border-width`, and a row's icon can be a tile through `--ui-link-list-icon-size`, `-bg`, `-color` and `-radius`. Defaults keep today's look.

## 0.1.0-alpha.12

### Patch Changes

- 7d69fcf: #958: `Stack` is the kit's one flex part: `gap` gains `none` and `xl`, `align` gains `end` and `baseline`, `justify` gains `center` and `around`, and new `wrap` and `stackBelow` (a row that becomes a column in a narrow container); new `StackItem` sizes a child (`grow`, `shrink`, `basis`). `Grid` with `2`, `3` or `4` now drops columns by its own width instead of the viewport's (`--ui-grid-min-column`), and gains `columns="auto"`; `planner` and `arch` switch by container query. Kit CSS has no width `@media` query any more (`.ui-page` is an inline-size container; a test stops new ones), and every `@container` condition uses a named breakpoint (`xs` 22rem, `sm` 36rem, `md` 48rem, `lg` 60rem). New tokens `--ui-space-*`, `--ui-stack-basis-*`, `--ui-grid-gap` and `--ui-grid-min-column`; the theme guide and the rules' owner decisions (2026-12-09) write down the variant convention and container queries.
- 7d69fcf: #957: `Image` takes a `fallback` label. A missing picture then draws as a panel of the image's own size with the label, never a broken-image icon: with JS off, CSS covers a broken picture in Chromium and Firefox (WebKit still shows its own broken image there); with JS, the island client marks the failed frame (`data-ui-image="failed"`, cleared on a later `load`) in every engine, including pictures that failed before it started. With `fallback` and no `src`, `Image` draws only the panel (a sized `<svg>` named by `alt`), with no request; `src` is required unless `fallback` is given. New tokens `--ui-image-fallback-bg`, `--ui-image-fallback-text`, `--ui-image-fallback-radius` and `--ui-image-fallback-font-size`. Without `fallback` the markup is the same bare `<img>`.
- 7d69fcf: #953: `LinkButton` (`/ui`), a real `<a href>` drawn as a button (`onNavigate` for a plain click); `FormSubmit` takes `size`, `fullWidth` and `edge`; a `success` variant on `Button`, `SubmitButton`, `LinkButton` and `FormSubmit` (one `ButtonVariant`, exported with `ButtonShape`), with a new `--success-edge` token. Button shape tokens `--ui-button-height-{sm,md,lg}`, `--ui-button-radius-{sm,md,lg}` and `--ui-button-font-weight-lg`, whose defaults keep today's look. From #954: input shape tokens `--ui-input-height`, `--ui-input-border-width`, `--ui-input-radius` and `--ui-input-font-size` (a text area's text is now the input's 0.9rem, was 0.85rem); `Form` takes `errorTitle` and `layout="inline"`; `FormField` takes `maxLength`, `inputMode`, `autocapitalize`, `spellcheck` and `placeholder`. `/test` gains `renderHtmlAsync` and a `locals` option, so a kit `Form` renders in a test. The theme guide's token kinds gain `size`, `weight` and `border-width`.
- 7d69fcf: #956: `Header` gains `variant` (`card`, the default and today's look, or `plain`), `size` (`md` or `display`), `eyebrow`, and a `back` link with `onBack`; today's props render today's markup. New `/ui` parts `Avatar` (`initial`, `label`, `size` `sm`–`xl`, `variant` `circle` or `square`, `href`) and `StatusDot` (`tone` `online`, `offline`, `warning` or `danger`), and `Badge tone="strong"` (its own `BadgeTone`; `Tone` is unchanged). Every look reads a new theme token: `--ui-header-*`, `--ui-avatar-*`, `--ui-status-dot-*`, `--ui-badge-strong-*`; the guide's token kinds gain `letter-spacing` and `line-height`. The choice tiles drop to one column by their container's width (`@container`), not the viewport's.
- 7d69fcf: #954: form fields for phone designs. `/view` gains `FormTextArea` (a text area bound to the kit `Form`: its no-JS value and field error), `FormCodeField` (a one-time code drawn as one box per character over one real input, `autocomplete="one-time-code"`, exactly `length` characters, a gap after each of `groups`; the server normalises the code), `FormChoiceTiles` and `FormSegmentedControl` (form-bound, so they work with JS off). `/ui` gains `ChoiceTiles` (radios drawn as tiles with a picture, a name and a line of description; `media` is a render prop passed in the island's own JSX) and `SegmentedControl`'s `asideOptions` (more values of the same field, drawn apart). The new styles are in `fields.css` and read the input shape tokens.
- 7d69fcf: #955: phone navigation parts, all real links that work with JS off. New `TabBar` (icon over label, fixed to the bottom above the safe-area inset with an in-flow spacer, `variant` `plain` or `pill`, `view-transition-name: ui-tab-bar`; one per page) and `LinkList` (link rows with an icon, a hint and a chevron, `variant` `inset` or `plain`; the hint moves beside the label in a wide container). `NavBar` gains `logo`, `brandHref` and `variant` (`panel`, today's look, or `bar`); `Tabs` gains `variant` (`pill`, `underline`, `segmented`, `chips` for filter links) and `overflow` (`wrap` or `scroll`), and `TabItem` a `count`; `FilterBar` takes a `label`. `Icon` gains `home`, `book`, `users`, `swap`, `calendar`, `user`, `menu`, `settings`, `help`, `gift` and `download`; an icon slot (`NavIcon`) takes an `IconName` or an element. New tokens `--ui-navbar-panel-radius`, `--ui-tabs-*`, `--ui-tab-bar-*` and `--ui-link-list-*`. `Tabs` now wraps when its tabs don't fit (`overflow="wrap"`, the default) instead of overflowing.

## 0.1.0-alpha.11

### Patch Changes

- 151aea5: Text inputs, text areas, the active tab and the bottom bar now follow the light and dark theme: they draw from tokens instead of fixed dark colors, so a light page no longer shows a black input or a sky-blue tab border. A new `--bg-input` token sets a text field's background (dark `#090c11`, as before; light `#ffffff`). `Button` and `SubmitButton` gain `size: 'lg'` (a 52 px call to action), `fullWidth`, and `edge`, a 3 px darker bottom border colored by the new `--accent-edge` token on primary buttons (`--border-strong` on default, `--danger` on danger). Existing buttons and dark-mode pages look the same.

## 0.1.0-alpha.10

### Patch Changes

- b2e3bd8: `vite dev` no longer crashes islands with "React is not defined": the kit's Vite plugin keeps `@alecsibilia/ui-kit` out of Vite's dep optimiser in every environment, so the kit's shipped `.jsx` goes through the app's Solid compiler instead of being pre-bundled with React's JSX transform. A route page's own CSS (the `*.component.css` its components import) now reaches the page's `<head>` on the first server response: `createRoutePages` names each page module to Solid's `lazy` by its `$$moduleUrl`, which a page under `<NoHydration>` needs before Solid asks the asset manifest for its CSS, in `vite dev` and in a build alike.

## 0.1.0-alpha.9

### Patch Changes

- 3fb1afe: An R2 or D1 binding with an underscore (`DEVICE_FILES`) now gets a valid resource name: one function, `resourceNamePart`, lowercases the binding and turns each `_` into `-` for every local and per-stage bucket and D1 name (`<app>-device-files-local`, `<app>-device-files-<stage>`); a binding with no underscore keeps its old name. The declaration check refuses an R2 binding whose bucket name would still be invalid, naming the binding and the rule. `ui-kit prerender` now finds a `vite` hoisted to a Bun workspace's root, through the same lookup `wrangler` uses (`nodeBin`), and every spawn the `ui-kit` command makes prints its error and the path it tried when it can't start.

## 0.1.0-alpha.8

### Patch Changes

- 97d6ff1: Move the private demo app from `packages/ui-kit-demo` to `packages/ui-kit/examples/demo` (excluded from the published tarball, with pack and structure checks enforcing the boundary).

## 0.1.0-alpha.7

### Minor Changes

- 0f698b3: Consolidate the CodeMirror 6 and Yjs editor surfaces under `@alecsibilia/ui-kit/elements/editor`, move CodeMirror and Yjs to optional peer dependencies, and make the default CSP strict on every page.
  
  - **Breaking (alpha):** Remove `@alecsibilia/ui-kit/ui/code-editor`, `@alecsibilia/ui-kit/ui/collab-text`, and `@alecsibilia/ui-kit/live/collab`. Import `CodeEditorSurface`, `CollabTextSurface`, and `CollabText` from `@alecsibilia/ui-kit/elements/editor` (allowed only in `.lazy` island modules by `ui-kit/layer-imports`).
  - **Optional editor peer dependencies:** Move all 10 CodeMirror and Yjs packages out of `dependencies` into optional `peerDependencies` (`peerDependenciesMeta` `optional: true`). Core subpaths — including `/test` and `/live/server` — load cleanly without CodeMirror or Yjs installed.
  - **Strict default CSP everywhere:** Prerendered pages now default to `style-src 'self'` with no `'unsafe-inline'` anywhere. Apps that mount an inline-style-injecting island (such as `@alecsibilia/ui-kit/elements/editor`) on a prerendered page opt in explicitly with `defineSecurity({ prerenderedInlineStyles: true })` in `src/security.ts`; SSR pages always use a per-request nonce and never emit `'unsafe-inline'`.

## 0.1.0-alpha.6

### Patch Changes

- 3cab928: Move live cursors to an SVG overlay with presentation attributes (`transform`, `opacity`, `fill`) and remove `style-src-attr 'unsafe-inline'` from the SSR Content-Security-Policy.
- 7adbe13: `wranglerBin` now walks up from `appDir` to the first existing `node_modules/.bin/wrangler` so `vite dev`, `ui-kit preview`, and `ui-kit measure-cpu` find a `wrangler` binary hoisted to a Bun workspace root while still preferring an app-local binary when present.

## 0.1.0-alpha.5

### Patch Changes

- 154e0e6: Spec: UI kit gaps for the HeartGold website ([#873](https://github.com/asibilia/luca-framework/issues/873))

## 0.1.0-alpha.4

### Patch Changes

- aff045d: The kit's minimum release age is now 5 days instead of 7: its install check fails only on a third-party pin published less than 5 days ago, and its consumer project installs under a 5-day `minimumReleaseAge`. An app whose `minimumReleaseAge` is longer than 5 days may need to exclude a kit pin until it ages.
- ade4feb: Spec: UI kit gaps for the armory move ([#852](https://github.com/asibilia/luca-framework/issues/852))
- 876ad16: Fix the final review's nits from spec [#852](https://github.com/asibilia/luca-framework/issues/852): `ui-kit prerender` rejects an app `_headers` that detaches the CSP (`! Content-Security-Policy`) and finds worker scripts only in `src/browser-tasks/`; the `_headers` checks move out of `/worker` into the build step; `Disclosure` takes a `focusId`; `happy-dom` moves to 20.0.11; `interactive-only-in-islands` gives `<Dialog>` its own message; plus small dedupes and doc fixes.

## 0.1.0-alpha.3

### Patch Changes

- 80ad5f7: The kit's guides now ship in the package, in `docs/` (they moved from the repo's `docs/guides/` to `packages/ui-kit/docs/`), with the UI kit advocate: a Claude Code subagent (`agents/ui-kit-advocate.md`) that reviews a plan against the kit and says what to do instead, reading the README and guides fresh from `node_modules/@alecsibilia/ui-kit/` each run. `ui-kit advocate install [--force]` copies it into the app's `.claude/agents/`.

## 0.1.0-alpha.2

### Patch Changes

- 201a13b: Releases now keep npm's `latest` tag on the newest alpha until a stable version ships, so `bun add @alecsibilia/ui-kit` (no tag) installs the newest kit. The README's install commands drop `@alpha`.

## 0.1.0-alpha.1

### Minor Changes

- b994db9: The UI kit's public functions now take one object argument instead of positional arguments (luca's coding standard), for example `hrefFor({ table, route })`, `navigate({ href, replace })`, `createQueryRegistry({ id, queries })`, `ctx.mutate({ mutation, input, toMessage })` and `runRead({ policy, program })`. Key names are the old parameter names. Kept positional on purpose: `update`-shaped functions (`updateRouter(model, msg)`), `story(update, init)`, `matchTag(value, handlers)`, callbacks whose shape a platform fixes (Solid's `handleNoJS`, the Worker route), and single-argument functions. The lint plugin's `no-public-cache-with-session`, `live-room-authorize` and `no-hardcoded-route-strings` rules read the new call shapes.
  
  Migration: wrap the arguments in an object named after the parameters, e.g. `roomRef(LIVE_ROOMS, 'plan', id)` becomes `roomRef({ decl: LIVE_ROOMS, type: 'plan', key: id })`, and `every(1000, toMessage, { key })` becomes `every({ ms: 1000, toMessage, key })` (trailing option objects are spread into the one object). The PR lists every changed signature.

### Patch Changes

- bd22a9f: Publish the UI kit and its lint plugin to npm from the release workflow, with the same trusted publishing as `@alecsibilia/luca`. Add `@alecsibilia/ui-kit/test/solid-preload`, a Bun preload that compiles the kit's Solid JSX, so plain Bun (such as `bun test`) can import the view subpaths from the published package.
- b9d8ab2: `ui-kit feature <name> --add` scaffolds a feature across the layers (model and its test, view, island, page) and wires it into the island table, the route table and the lint feature list. `ui-kit feature <name> --remove` shows what deleting a feature would do, and `--remove --yes` deletes its files and registry entries, then reports the files that still import them.

## 0.1.0-alpha.0

### Minor Changes

- 7def564: Bring in the UI kit (`@alecsibilia/ui-kit`: Foldkit-style models, islands, live rooms, and the Worker, Vite, build and Alchemy plumbing for Cloudflare Workers apps on Solid 2 and Effect 4) and its lint plugin (`@alecsibilia/oxlint-plugin-ui-kit`), from the spike. Not published yet.
