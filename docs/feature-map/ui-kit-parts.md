# UI kit parts

The UI kit's view parts (`@alecsibilia/ui-kit/ui` and `/ui/chart`, with the form parts of `/view`): the closed component set an app's pages, islands and views draw with. They read only theme tokens (`docs/ui-kit-theme.md`), never write a `style` attribute, and work with JS off unless a section says otherwise. Their server markup is checked with `renderHtml` (or `renderHtmlAsync` for a kit `Form`), and their behaviour in view probes under `packages/ui-kit/testing/`. Forms, the theme and the rest of the kit are on [ui-kit.md](ui-kit.md).

## Layout: Stack, StackItem, Grid and container queries

`Stack` is the kit's one flex part: `direction`, `gap` (`none` to `xl`, the `--ui-space-*` steps), `align` (`start`, `center`, `end`, `baseline`, `stretch`), `justify` (`start`, `center`, `between`, `around`, `end`), `wrap`, and `stackBelow` (a row that becomes a column in a container narrower than `xs`, `sm`, `md` or `lg`). `StackItem` sizes one child (`grow`, `shrink`, `basis`). `Grid` with `2`, `3` or `4` drops columns by its own width (`--ui-grid-min-column`), `auto` fits as many as there is room for (with `2`, `3`, `4` or `auto`, `minColumn` `sm` or `lg` gives one grid the narrower or wider `--ui-grid-min-column-sm` / `-lg`, through a private `--ui-grid-min` set in `base.css`), and `planner` and `arch` go to one column by container query. Kit CSS has no width `@media` query; every `@container` condition uses a named breakpoint, and visual parts take token-driven variants (the theme guide's "Variants and breakpoints"; the owner decision of 2026-12-09 in `ui-kit-rules.md`), and another look is a token the app sets, not a new prop ("Expose a token, don't add a part", 2026-12-09). `Page` is an inline-size container with `inline-size: 100%`, so it fills a flex parent rather than shrinking to its padding, and its side padding is `--ui-page-padding-inline` (24px). The styles are `src/ui/styles/layout.css`.

Reached by: `@alecsibilia/ui-kit/ui` (`Stack`, `StackItem`, `Grid`).

Tests:

- `packages/ui-kit/src/ui/components/layout-parts.test.ts` (today's `Stack` markup pinned; the new props; `Grid`'s reflow and `minColumn`; `Page` filling its parent and its padding token; `Card`'s tones and their tokens)
- `packages/ui-kit/src/ui/styles/container-queries.test.ts` (no width `@media` in kit CSS; only named breakpoints in `@container`)

## Buttons

`Button`, `SubmitButton`, `LinkButton` (a real `<a href>` drawn as a button, `onNavigate` for a plain click) and the kit `Form`'s `FormSubmit` share one `ButtonVariant` (`default`, `primary`, `danger`, `ghost`, `success`, `dashed`) and one `ButtonShape` (`size`, `fullWidth`, `edge`). Each size reads its own height, radius and (for `lg`) weight tokens, `--ui-button-height-*`, `--ui-button-radius-*` and `--ui-button-font-weight-lg`; a `default` button reads `--ui-button-default-bg`, `-text` and `-border`; a success edge reads `--success-edge`; the `primary`, `success` and `danger` labels read `--ui-button-primary-text`, `--ui-button-success-text` and `--ui-button-danger-text`, set in all three scheme blocks (defaults `var(--bg)`, `var(--bg)`, `var(--danger)`). `dashed` (an "Add a BLOCK" row) is a dashed outline drawn from `--ui-button-dashed-border`, `-border-width`, `-text` and `-bg`; `edge` adds no class on it. `Card`'s `tone` (`accent`, `success`, `warning`, `danger`, `violet`) reads `--ui-card-<tone>-border` and `-bg`. Body text: `Text` reads `--ui-body-size` and the page's line height is `--ui-body-leading`.

Reached by: `@alecsibilia/ui-kit/ui` (`Button`, `SubmitButton`, `LinkButton`) and `@alecsibilia/ui-kit/view` (`FormSubmit`).

Tests:

- `packages/ui-kit/src/ui/button-shapes.test.ts`
- `packages/ui-kit/src/view/form.test.ts` (a shaped `FormSubmit` inside a `Form`, pending too)

## Form fields for phone designs

The kit `Form`'s fields beyond a text input, each reading the form's field error and a no-JS post's value: `FormTextArea`, `FormCodeField` (one real input, `length` decorative boxes with a gap after each group; its `maxlength` is `length` plus one per gap plus two spare, so a code pasted with its separators ("ABCD-EFGH", or "123 456" with no groups) is not cut short, and the server normalises it; no paste handler), `FormChoiceTiles` and `FormSegmentedControl` (`/view`); and the island controls they wrap, `ChoiceTiles` (radios drawn as picture tiles, `media` a render prop) and `SegmentedControl`'s `asideOptions` (`/ui`). Field shapes read the input shape tokens; the styles are `src/ui/styles/fields.css`.

Reached by: `@alecsibilia/ui-kit/view` (`FormTextArea`, `FormCodeField`, `FormChoiceTiles`, `FormSegmentedControl`) and `@alecsibilia/ui-kit/ui` (`ChoiceTiles`, `SegmentedControl`).

Tests:

- `packages/ui-kit/src/view/form-fields.test.ts` (server markup, field errors, `codeBoxes`' `maxLength`, and no-JS round trips through `formActionHandler` and the flash cookie, one posting "ABCD-EFGH" and an ungrouped "123 456")
- `packages/ui-kit/src/ui/form-controls.test.ts` (`ChoiceTiles` and an aside option: markup, and their change Messages in the controls view probe)
- `packages/ui-kit/scripts/theme-guides.test.ts` (`fields.css` reads only tokens)

## Page head, Avatar, StatusDot, strong Badge, stat bars

`Header`'s looks and display parts: `variant` `card` (today's panel) or `plain` (on the page), `size="display"` (the `--ui-header-display-*` tokens), an `eyebrow` and a `back` link (`chevron-left`, `onBack` for a plain click), the title still the page's `<h1>` and `subtitle` its lede; `Avatar` (an initial in a `circle` or `square`, `sm` to `xl`, named by `label`, a link with `href`; its letters' font is the `--ui-avatar-font` token, not a prop); `StatusDot` (`online`, `offline`, `warning`, `danger`, an `aria-hidden` dot before the words; with `label` and no words, the dot alone, an image named by `label`); `Badge tone="strong"`; and `BarChart`'s `variant` `bars` (the default) or `stat` (a labelled stat row, the value an item's `valueText` the app formats, such as "45 / 255"; the list is an inline-size container, and a stat row puts its label and value above the bar below `xs`). Each look reads a `--ui-header-*`, `--ui-avatar-*`, `--ui-status-dot-*`, `--ui-badge-strong-*` or `--ui-bar-*` token; the styles are `src/ui/styles/display.css`.

Reached by: `@alecsibilia/ui-kit/ui` (`Header`, `Avatar`, `StatusDot`, `Badge`, `BarChart`).

Tests:

- `packages/ui-kit/src/ui/components/layout.test.ts` (today's `Header` markup pinned; the plain display head's order)
- `packages/ui-kit/src/ui/components/display-parts.test.ts` (`Avatar` `font`; `BarChart`'s markup pinned, its `stat` variant and its CSS)

## Navigation for phone designs

Real links that work with JS off, keyed by `id`, the active one `aria-current="page"`, with `onSelect` / `onNavigate` for a plain click: `TabBar` (a bottom bar of icon-over-label links, fixed above the safe-area inset with an in-flow spacer of the same height, `variant` `plain` or `pill`, its own `view-transition-name: ui-tab-bar`, one per page); `LinkList` (link rows with an icon, a label, a hint beside it in a wide container, and a chevron; `variant` `inset` or `plain`; the inset box's border width is `--ui-link-list-inset-border-width`, and a row's icon becomes a tile through `--ui-link-list-icon-size`, `-bg`, `-color` and `-radius`, off by default); `NavBar`'s `logo`, `brandHref` and `variant` (`panel` or `bar`), its brand text read from `--ui-navbar-brand-size`, `-weight` and `-tracking`; `Tabs`' `variant` (`pill`, `underline`, `segmented`, `chips`, the filter links, coloured by `--ui-tabs-chips-bg`, `-text`, `-border` and their `-active-` forms), `overflow` (`wrap` or `scroll`, one row that scrolls sideways), `TabItem.count`, and an optional `TabItem.href` (with none, an unlinked tab: `<a role="link" aria-disabled="true">` with no `href` or `tabindex`, `.ui-tab--unlinked`, skipped by `onSelect` and `focusId`, never current); `FilterBar`'s `label`; `Link`'s `variant` (`default`, or `plain`: a block that wraps a whole row, inheriting its colour with no underline, its hover fill, focus ring and radius read from `--ui-link-plain-*`); and eleven more `Icon` names (`home`, `book`, `users`, `swap`, `calendar`, `user`, `menu`, `settings`, `help`, `gift`, `download`). An icon slot (`NavIcon`) takes an `IconName` or an element. Each look reads `--ui-navbar-*`, `--ui-tabs-*`, `--ui-tab-bar-*` or `--ui-link-list-*` tokens; the styles are `src/ui/styles/navigation.css`.

Reached by: `@alecsibilia/ui-kit/ui` (`TabBar`, `LinkList`, `NavBar`, `Tabs`, `FilterBar`, `Icon`).

Tests:

- `packages/ui-kit/src/ui/navigation.test.ts` (today's `NavBar` and `Tabs` markup pinned; each new part and prop; an unlinked tab; the chip and brand tokens; the tab bar's transition name and shared height)

## Design pass round 3 (#973)

More of each part's look as tokens, every default today's look: `Page` top padding, `Section` gap, the level-2 heading, `Text`, `Notice` (per tone), `Disclosure` (its closed and open markers, from `details[open]` with no JS), field labels, input padding and border colour, `FormCodeField`, `ChoiceTiles` (a CSS tick, off by default), `Tabs`, `LinkList`, `Link`, `Badge`, `Card` (its edge, and `tone="muted"`), the `Header` back link, `Avatar` letters, `StatusDot`, the icon `Popover` trigger, `NavBar` padding, `BarChart` rows and `StickyBottomBar`. Also `Page`'s bottom padding, the `Header` gap, the large button's label size and padding, the code boxes' gap, border and bottom edge, and a field's error colour; `--ui-scrollbar-width` (the page, tables, code and logs) and `--ui-scrollbar-strip-width` (a scrolling tab strip) hide or narrow scrollbars, which still scroll. The text, notice and form tokens live in `src/ui/styles/text-form-tokens.css`, and the token table is split into `docs/ui-kit-theme.md`, `ui-kit-theme-parts.md` and `ui-kit-theme-forms.md`, all three read by `ui-kit check`. New props: `Text`'s `size` and its `danger`, `warning` and `success` variants; `Notice`'s `icon` and `announce`; `Card tone="muted"`; `Bleed`; `LinkListItem`'s `badge` and `trailing`; `ChoiceTileOption.span`; `SegmentedControl`'s `variant` (`chips` or `track`); `hideLabel` and `optional` on `Field` and every form field; and `Form`'s `errorTitle` by error tag (`formErrorTagOf`). A tab, filter chip or tab bar item with a count is named "label count". Three icons: `plus`, `minus`, `more-vertical`. The `2xs` breakpoint (20rem) is `ChoiceTiles`' one-column width. `ui-kit preview --media-origin` serves a local picture server at the same-origin `/_preview-media/` path, on a preview only: GET and HEAD, no cookies upstream, never in `_headers` or a deploy, and the CSP unchanged.

Reached by: `@alecsibilia/ui-kit/ui`, `@alecsibilia/ui-kit/view` and the kit's `styles.css`.

Tests:

- `packages/ui-kit/src/ui/styles/part-tokens.test.ts` (each part reads its token, and each token's default resolves to alpha.14's value)
- `packages/ui-kit/src/ui/part-props.test.ts` (each new `/ui` prop's markup, and the counted names)
- `packages/ui-kit/src/view/form-options.test.ts` (`errorTitle` by tag for the model's and a no-JS post's failure, `hideLabel`, `optional`, `span`, the track variant, a `StickyBottomBar` in a form)
- `packages/ui-kit/src/vite/preview-media.test.ts` (the origin check, the proxied GET and HEAD, the headers kept and dropped, 405 on other methods, and the generated entry)

## Design pass round 4 (#981)

New inline/list parts (`Strong`, `List`, `ListItem`), `Space` `2xs` (`--ui-space-2xs`), `Header` `media` (`--ui-header-media-gap`) and `--ui-header-eyebrow-leading`, `Card` gap/title tokens (`--ui-card-gap`, `--ui-card-title-size`, `-weight`, `-tracking`, per-tone `-title`, with `--ui-card-muted-title-*` defaulting to `--ui-card-title-*`), `Notice` `tone="neutral"`, `Disclosure` `marker` (`'start' | 'end'`, reading `--ui-disclosure-marker` / `-open` and `--ui-disclosure-marker-end-color`), `StatusDot` per-tone label weights and text colours, `Badge` orthogonal `variant` (`'soft' | 'solid'`, per-tone solid tokens, `justify-content: center`, `--ui-badge-min-size`, `--ui-badge-font`), small button tokens (`--ui-button-sm-font-size`, `-padding`, `-font-weight`, `-emphasis-font-weight`), `opacity` token kind and `--ui-form-submit-incomplete-opacity` (`.ui-button:disabled` keeps precedence), `FormCodeField` `required` `minlength` and `--ui-code-field-box-border` / `-failed-border` (on `Failed` and `Rejected`, `:focus-within` winning), `FormSubmit` `failedLabel` (on `Failed` and `Rejected`, JS and no-JS), `StickyBottomBar` `fill` (`'content' | 'full'`, omitting empty slots), field hint tokens (`--ui-field-hint-size`, `-color`), `underline` tabs `padding-block`/`padding-inline` + `--ui-tabs-underline-gap`, `segmented` tabs `--ui-tabs-segmented-active-font-weight`, `LinkList` optional `href` (discriminated union, narrowed `onNavigate`, omitting `<nav>` when all rows are plain, `Image` fill/clip in row icon), and `BarChart` per-bar `max` (fallback when `<= 0`, clamped to 100) plus `stackBelow` narrowed to `variant="stat"`.

Reached by: `@alecsibilia/ui-kit/ui`, `@alecsibilia/ui-kit/view`, `@alecsibilia/ui-kit/logic` and the kit's `styles.css`.

Tests:

- `packages/ui-kit/src/ui/styles/part-tokens-round-4.test.ts` (every round-4 token reads its token and resolves to today's default, plus the CSS structure checks)
- `packages/ui-kit/src/ui/part-props-round-4.test.ts` (server markup for every round-4 part, prop and union member)
- `packages/ui-kit/src/view/form.test.ts` (`FormSubmit` `failedLabel` on `Failed` and `Rejected`, JS and no-JS re-render)
- `packages/ui-kit/src/view/form-fields.test.ts` (`FormCodeField` `minlength` when `required`, and failed boxes on `Failed` and `Rejected`, JS and no-JS re-render)

## Kit static parts

The kit's static UI parts, which work at zero JS: `Disclosure` (native `<details>`), `Progress` (native `<progress>`), `Image` (required width, height and alt; with a `fallback` label a missing picture draws as a panel of its size, never a broken-image icon: CSS alone with JS off in Chromium and Firefox, and the island client's `watchImageFallbacks`, started before anything else, marks a failed frame in every engine; with no `src` the panel is a sized `<svg>`) and `Icon` (twenty-six bundled inline SVGs). `ui-kit check` fails an `Image` whose `src` literal is on a host outside the app's `img` hosts. The type probe `testing/static-parts.check.tsx` (a missing `width`, `height` or `alt` on `Image`, or an unknown `Icon` name, or `minColumn` on a `planner` or `arch` `Grid`, is a type error, and the probe's icon list must name every `IconName`) is checked by the types gate, `tsc -p packages/ui-kit`, which includes `testing/`.

Reached by: `@alecsibilia/ui-kit/ui` and `ui-kit check`.

Tests:

- `packages/ui-kit/src/ui/static-parts.test.ts`
- `packages/ui-kit/src/client/image-fallback.test.ts` (the client marks a failed or already-failed frame, never a loaded one, and clears it on `load`)
- `packages/ui-kit/src/build/check.test.ts` (the Image host check)

## Charts

The `/ui/chart` subpath: `ChartFrame`, `ChartAxis`, `ChartBars`, `ChartLine` and `ChartRule`, SVG parts sized by `viewBox`, keyed by mark `id`, colored by the twelve `--ui-chart-N` series tokens, with the same numbers as a table in a `<details>`. The parts take `/logic`'s chart geometry types, so `stackMarks`, `niceTicks` and `linePath` output feeds them as-is. `BarChart` is drawn as SVG. The architecture guide states the rendering rule.

Reached by: `@alecsibilia/ui-kit/ui/chart`.

Tests:

- `packages/ui-kit/src/ui/chart/chart.test.ts` (with the view probe `packages/ui-kit/testing/chart/chart-marks.view.probe.tsx`)
- `packages/ui-kit/scripts/check-install.test.ts`

## Popover and Tooltip

`Popover` and `Tooltip` on the native `popover` attribute: a trigger linked by `popovertarget` or `aria-describedby`, showing only the app's own content. `Popover`'s `trigger={{ icon }}` draws the trigger as a kit `IconName` alone, with `label` only its accessible name (`aria-label`, "Options for Lyra"). Their open state stays native (a documented exception to "the model holds all state"). The tooltip's hover, focus and Escape checks run in a view probe, `testing/view-probe/tooltip.view.probe.tsx`.

Reached by: `@alecsibilia/ui-kit/ui` (`Popover`, `Tooltip`).

Tests:

- `packages/ui-kit/src/ui/popover.test.ts`

## Pointer drag part

The kit's `PointerDrag` (`/ui`): keeps pointer state itself, sends Messages only on drag start, drop, cancel and step, and offers an exact-value input.

Reached by: `<PointerDrag>` in an island's view.

Tests:

- `packages/ui-kit/src/ui/pointer-drag.test.ts`
- `packages/oxlint-plugin-ui-kit/src/rules.test.ts` (`PointerDrag` is island-only, by the `interactive-only-in-islands` fixtures)

## Chart handle

`ChartHandle` (`/ui/chart`): a draggable chart point that is an ARIA slider. Pointer positions stay inside the part; Messages go out on start, drop (in viewBox coordinates), cancel and arrow-key step. It is island-only, and sits in a `ChartFrame` set to `interactive`, whose SVG is then a `group` rather than an `img` (an `img` hides its children from the accessibility tree).

Reached by: `<ChartHandle>` in an island's chart.

Tests:

- `packages/ui-kit/src/ui/chart/chart-handle.test.ts` (with the view probe `packages/ui-kit/testing/chart/chart-handle.view.probe.tsx`)
- `packages/oxlint-plugin-ui-kit/src/rules.test.ts` (`ChartHandle` is island-only, by the `interactive-only-in-islands` fixtures)
