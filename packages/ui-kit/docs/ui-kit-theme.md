# Theme: tokens, light and dark

The kit's design tokens are CSS custom properties and a public contract: kit parts and app components read them with `var(--…)`, and an app may override any. Every token has a dark and a light value; the page follows the visitor's system setting unless the visitor picks one. Back to the [kit README](../README.md).

## Schemes

`src/ui/styles/tokens.css` and `src/ui/styles/text-form-tokens.css` (loaded by the kit's `styles.css`, in that order) each have four blocks, in this order:

1. `:root`: the tokens every scheme shares (radii, fonts, sizes, weights and border widths).
2. `:root, html[data-theme="dark"]`: `color-scheme: dark` and every color token's dark value. Dark is the default when the system has no preference.
3. `@media (prefers-color-scheme: light)` with `:root:not([data-theme="dark"])`: `color-scheme: light` and every light value, so a light system setting wins unless the visitor forced dark.
4. `html[data-theme="light"]`: `color-scheme: light` and every light value, for a visitor who forced light.

No inline script: the server writes `data-theme` on `html` from the visitor's cookie, so the first paint is in the right scheme.

Kit parts follow the scheme: `components.css` reads only tokens, and a translucent color is a `color-mix(in srgb, var(--token) N%, transparent)` (shadows and overlays mix `black`). So do `workbench.css`'s form fields, tabs and bottom bar (`.ui-input`, `.ui-textarea`, `.ui-tab--active`, `.ui-bottom-bar`); a text field's background is `--bg-input`. The exception is the code workbench (code blocks, the code editor): dark in both schemes, with its own color literals.

## Tokens

A token's `Kind` is `color`, `radius`, `font`, `size` (a length, `auto`, or a padding's lengths), `weight` (a font weight or `inherit`), `border-width`, `letter-spacing`, `line-height`, `content` (a marker: `normal` or a string), `keyword` (a CSS keyword, such as `uppercase` or `underline`), `shadow` (a `box-shadow`, or `none`) or `opacity` (a number from `0` to `1`). A `color` token is set in the dark block and both light blocks, with its two values in `Dark` and `Light` (a color may be another token, `var(--accent)`). Any other token is set once, in the first `:root` block; its one value is shown in both columns.

This table holds the base tokens: the palette, chart series, radii, fonts, spacing and the page's layout. Each part's own tokens are in two more guides: [ui-kit-theme-parts.md](ui-kit-theme-parts.md) (buttons, inputs, headers, cards, tabs, lists, charts; `tokens.css`) and [ui-kit-theme-forms.md](ui-kit-theme-forms.md) (text, notices, disclosures, field labels, code fields, choice tiles, the segmented track and the bottom bar; `text-form-tokens.css`). The defaults keep the kit's look; an app changes a part by setting its tokens.

| Token | Kind | Dark | Light | Use |
| --- | --- | --- | --- | --- |
| `--bg` | color | `#0b0e14` | `#f7f9fc` | Page background |
| `--bg-elevated` | color | `#121722` | `#ffffff` | Cards, popovers and dialogs |
| `--bg-surface` | color | `#171e2c` | `#f1f4f9` | Inset surfaces and default buttons |
| `--bg-muted` | color | `#1d2536` | `#e7ecf3` | Hover and muted fills |
| `--bg-input` | color | `#090c11` | `#ffffff` | Text inputs and text areas |
| `--border` | color | `#273247` | `#d5dce7` | Borders and dividers |
| `--border-strong` | color | `#374663` | `#b4c0d2` | Strong borders and focus outlines |
| `--text` | color | `#e6edf7` | `#0f172a` | Body text |
| `--text-muted` | color | `#93a4be` | `#475569` | Secondary text |
| `--text-subtle` | color | `#6b7c96` | `#64748b` | Hints and captions |
| `--accent` | color | `#38bdf8` | `#0369a1` | Links, primary actions, info tone |
| `--accent-soft` | color | `rgba(56, 189, 248, 0.14)` | `rgba(3, 105, 161, 0.1)` | Accent fills |
| `--accent-edge` | color | `#0284c7` | `#075985` | The bottom edge of a primary `Button` with `edge` |
| `--success` | color | `#34d399` | `#047857` | Success tone |
| `--success-soft` | color | `rgba(52, 211, 153, 0.14)` | `rgba(4, 120, 87, 0.1)` | Success fills |
| `--success-edge` | color | `#059669` | `#065f46` | The bottom edge of a success `Button` with `edge` |
| `--warning` | color | `#fbbf24` | `#b45309` | Warning tone |
| `--warning-soft` | color | `rgba(251, 191, 36, 0.14)` | `rgba(180, 83, 9, 0.1)` | Warning fills |
| `--danger` | color | `#f87171` | `#b91c1c` | Danger tone and errors |
| `--danger-soft` | color | `rgba(248, 113, 113, 0.16)` | `rgba(185, 28, 28, 0.1)` | Danger fills |
| `--violet` | color | `#a78bfa` | `#6d28d9` | Violet tone |
| `--violet-soft` | color | `rgba(167, 139, 250, 0.16)` | `rgba(109, 40, 217, 0.1)` | Violet fills |
| `--ui-chart-1` | color | `#38bdf8` | `#0284c7` | Chart series `s1` |
| `--ui-chart-2` | color | `#a78bfa` | `#7c3aed` | Chart series `s2` |
| `--ui-chart-3` | color | `#34d399` | `#059669` | Chart series `s3` |
| `--ui-chart-4` | color | `#fbbf24` | `#d97706` | Chart series `s4` |
| `--ui-chart-5` | color | `#f87171` | `#dc2626` | Chart series `s5` |
| `--ui-chart-6` | color | `#f472b6` | `#db2777` | Chart series `s6` |
| `--ui-chart-7` | color | `#22d3ee` | `#0891b2` | Chart series `s7` |
| `--ui-chart-8` | color | `#a3e635` | `#65a30d` | Chart series `s8` |
| `--ui-chart-9` | color | `#fb923c` | `#ea580c` | Chart series `s9` |
| `--ui-chart-10` | color | `#818cf8` | `#4f46e5` | Chart series `s10` |
| `--ui-chart-11` | color | `#2dd4bf` | `#0d9488` | Chart series `s11` |
| `--ui-chart-12` | color | `#e879f9` | `#c026d3` | Chart series `s12` |
| `--radius-sm` | radius | `6px` | `6px` | Small corners (badges, inputs) |
| `--radius-md` | radius | `10px` | `10px` | Buttons and cards |
| `--radius-lg` | radius | `14px` | `14px` | Large panels and dialogs |
| `--font-sans` | font | `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` | `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` | Body text |
| `--font-mono` | font | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | Code and numbers |
| `--font-display` | font | `var(--font-sans)` | `var(--font-sans)` | Headings and display text |
| `--ui-body-size` | size | `0.9rem` | `0.9rem` | Body text size (`Text`) |
| `--ui-body-leading` | line-height | `1.5` | `1.5` | The page's line height, which body text inherits |
| `--ui-space-2xs` | size | `2px` | `2px` | Spacing step `2xs` (`Stack` `gap`) |
| `--ui-space-xs` | size | `6px` | `6px` | Spacing step `xs` (`Stack` `gap`) |
| `--ui-space-sm` | size | `10px` | `10px` | Spacing step `sm` (the default `Stack` gap) |
| `--ui-space-md` | size | `16px` | `16px` | Spacing step `md` |
| `--ui-page-padding-inline` | size | `24px` | `24px` | A `Page`'s side padding |
| `--ui-page-padding-top` | size | `28px` | `28px` | A `Page`'s top padding |
| `--ui-page-padding-bottom` | size | `96px` | `96px` | A `Page`'s bottom padding |
| `--ui-scrollbar-width` | keyword | `auto` | `auto` | The page's, tables', code blocks' and logs' scrollbars (`scrollbar-width`): `none` hides them and their gutter, `thin` narrows them; they still scroll by touch, wheel and keys |
| `--ui-scrollbar-strip-width` | keyword | `thin` | `thin` | A scrolling `Tabs` strip's scrollbar; set it with `--ui-scrollbar-width` to hide every scrollbar |
| `--ui-section-gap` | size | `14px` | `14px` | The gap between a `Section`'s heading and its content |
| `--ui-space-lg` | size | `24px` | `24px` | Spacing step `lg` |
| `--ui-space-xl` | size | `32px` | `32px` | Spacing step `xl` |
| `--ui-stack-basis-sm` | size | `12rem` | `12rem` | A `StackItem` with `basis="sm"` |
| `--ui-stack-basis-md` | size | `18rem` | `18rem` | A `StackItem` with `basis="md"` |
| `--ui-stack-basis-lg` | size | `24rem` | `24rem` | A `StackItem` with `basis="lg"` |
| `--ui-grid-gap` | size | `var(--ui-space-md)` | `var(--ui-space-md)` | A `Grid`'s gap |
| `--ui-grid-min-column` | size | `14rem` | `14rem` | The narrowest a `Grid` column gets before the grid drops a column |
| `--ui-grid-min-column-sm` | size | `9rem` | `9rem` | A `minColumn="sm"` `Grid`'s narrowest column |
| `--ui-grid-min-column-lg` | size | `20rem` | `20rem` | A `minColumn="lg"` `Grid`'s narrowest column |

A test (`src/ui/styles/tokens.test.ts`) fails if the three guides' tables and the two token sheets differ, or if a token is declared in both sheets. `ui-kit check` accepts in an app's `src/theme.css` every token the three tables list.

## Variants and breakpoints

**Variants.** A part's looks read `--ui-<part>-*` tokens from the part and form guides; an app sets those in `src/theme.css` rather than asking for a new prop ([looks](ui-kit-theme-app.md#per-part-looks)).

**Breakpoints.** Parts lay out by their container's width, not the viewport's, to fit a phone, a side panel or a card. Kit CSS has no width `@media` query (only `prefers-*` and `print`), and every `@container` condition uses one of these widths (a test holds both). CSS can't read a token in a container condition, so breakpoints are fixed names:

| Name | Width | Used by |
| --- | --- | --- |
| `2xs` | `20rem` | `ChoiceTiles` (one column) |
| `xs` | `22rem` | `FormCodeField`, `BarChart variant="stat"`, `stackBelow` |
| `sm` | `36rem` | `LinkList` (hint beside the label above it), `stackBelow="sm"` |
| `md` | `48rem` | `stackBelow="md"` |
| `lg` | `60rem` | `Grid columns="planner"` (one column), `stackBelow="lg"` |
| `arch` | `65rem` | `Grid columns="arch"` (one column) |

`.ui-page` is a container, and so is a `stackBelow` stack's frame, a `ChoiceTiles` fieldset, a `LinkList` and a `BarChart`. `Grid` with `2`, `3` or `4` needs no query: it drops columns narrower than `--ui-grid-min-column` (or its `minColumn` token).

## The app's theme and the visitor's choice

An app sets its token values in `src/theme.css`, imported only by `src/document.tsx`. The visitor's choice is `light`, `dark` or `auto` (follow the system: no `data-theme` on `html`). Per-part tokens, that file and how the choice is kept (JS off too): [ui-kit-theme-app.md](ui-kit-theme-app.md).

## Prerendered pages

A prerendered page (`render: "prerender"`) is built with no request: it has no `data-theme` on `html` and follows only `prefers-color-scheme`, whatever the cookie says.

## Testing

`renderHtml({ view, state, request })` from `/test` renders inside a request event for `request`, so a test can check the `data-theme` a cookie gives (see [ui-kit-testing.md](ui-kit-testing.md)).
