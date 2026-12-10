# Theme: tokens, light and dark

The kit's design tokens are CSS custom properties and a public contract: kit parts and app components read them with `var(--…)`, and an app may override any. Every token has a dark and a light value; the page follows the visitor's system setting unless the visitor picks one. Back to the [kit README](../README.md).

## Schemes

`src/ui/styles/tokens.css` (loaded by the kit's `styles.css`) has four blocks, in this order:

1. `:root`: the tokens every scheme shares (radii, fonts, sizes, weights and border widths).
2. `:root, html[data-theme="dark"]`: `color-scheme: dark` and every color token's dark value. Dark is the default when the system has no preference.
3. `@media (prefers-color-scheme: light)` with `:root:not([data-theme="dark"])`: `color-scheme: light` and every light value, so a light system setting wins unless the visitor forced dark.
4. `html[data-theme="light"]`: `color-scheme: light` and every light value, for a visitor who forced light.

No inline script: the server writes `data-theme` on `html` from the visitor's cookie, so the first paint is in the right scheme.

Kit parts follow the scheme: `components.css` reads only tokens, and a translucent color is a `color-mix(in srgb, var(--token) N%, transparent)` (shadows and overlays mix `black`). So do `workbench.css`'s form fields, tabs and bottom bar (`.ui-input`, `.ui-textarea`, `.ui-tab--active`, `.ui-bottom-bar`); a text field's background is `--bg-input`. The exception is the code workbench (code blocks, the code editor): dark in both schemes, with its own color literals.

## Tokens

A token's `Kind` is `color`, `radius`, `font`, `size` (a length or `auto`), `weight` (a font weight), `border-width`, `letter-spacing` or `line-height`. A `color` token is set in the dark block and both light blocks, with its two values in `Dark` and `Light` (a color may be another token, `var(--accent)`). Any other token is set once, in the first `:root` block; its one value is shown in both columns.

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
| `--ui-header-eyebrow-color` | color | `var(--accent)` | `var(--accent)` | A `Header` eyebrow's colour |
| `--ui-avatar-bg` | color | `var(--accent-soft)` | `var(--accent-soft)` | An `Avatar`'s fill |
| `--ui-avatar-text` | color | `var(--accent)` | `var(--accent)` | An `Avatar`'s letters |
| `--ui-status-dot-online` | color | `var(--success)` | `var(--success)` | A `StatusDot` with `tone="online"` |
| `--ui-status-dot-offline` | color | `var(--text-muted)` | `var(--text-muted)` | A `StatusDot` with `tone="offline"` |
| `--ui-status-dot-warning` | color | `var(--warning)` | `var(--warning)` | A `StatusDot` with `tone="warning"` |
| `--ui-status-dot-danger` | color | `var(--danger)` | `var(--danger)` | A `StatusDot` with `tone="danger"` |
| `--ui-badge-strong-bg` | color | `var(--text)` | `var(--text)` | A `strong` `Badge`'s fill |
| `--ui-badge-strong-text` | color | `var(--bg)` | `var(--bg)` | A `strong` `Badge`'s text |
| `--ui-tabs-underline-color` | color | `var(--accent)` | `var(--accent)` | The active `underline` tab's line and label |
| `--ui-tabs-segmented-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `segmented` switch's track |
| `--ui-tabs-segmented-active-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | A `segmented` switch's chosen side |
| `--ui-tab-bar-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | A `TabBar`'s fill |
| `--ui-tab-bar-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `TabBar` item's icon and label |
| `--ui-tab-bar-active` | color | `var(--accent)` | `var(--accent)` | The active `TabBar` item |
| `--ui-tab-bar-pill-bg` | color | `var(--accent-soft)` | `var(--accent-soft)` | The active icon's fill in a `pill` `TabBar` |
| `--ui-link-list-inset-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | An `inset` `LinkList`'s fill |
| `--ui-link-list-icon-bg` | color | `transparent` | `transparent` | A `LinkList` row icon's tile |
| `--ui-link-list-icon-color` | color | `var(--text-muted)` | `var(--text-muted)` | A `LinkList` row's icon |
| `--ui-image-fallback-bg` | color | `var(--bg-muted)` | `var(--bg-muted)` | A missing picture's panel; an app may set it on its own class to tint one picture's panel |
| `--ui-image-fallback-text` | color | `var(--text-subtle)` | `var(--text-subtle)` | That panel's label |
| `--ui-tabs-chips-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `chips` tab's fill |
| `--ui-tabs-chips-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `chips` tab's label |
| `--ui-tabs-chips-border` | color | `var(--border)` | `var(--border)` | A `chips` tab's border |
| `--ui-tabs-chips-active-bg` | color | `var(--accent-soft)` | `var(--accent-soft)` | The active `chips` tab's fill |
| `--ui-tabs-chips-active-text` | color | `var(--accent)` | `var(--accent)` | The active `chips` tab's label |
| `--ui-tabs-chips-active-border` | color | `color-mix(in srgb, var(--accent) 45%, transparent)` | `color-mix(in srgb, var(--accent) 45%, transparent)` | The active `chips` tab's border |
| `--ui-card-accent-border` | color | `color-mix(in srgb, var(--accent) 35%, transparent)` | `color-mix(in srgb, var(--accent) 35%, transparent)` | A `accent` `Card`'s border |
| `--ui-card-accent-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | Its fill |
| `--ui-card-success-border` | color | `color-mix(in srgb, var(--success) 35%, transparent)` | `color-mix(in srgb, var(--success) 35%, transparent)` | A `success` `Card`'s border |
| `--ui-card-success-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | Its fill |
| `--ui-card-warning-border` | color | `color-mix(in srgb, var(--warning) 40%, transparent)` | `color-mix(in srgb, var(--warning) 40%, transparent)` | A `warning` `Card`'s border |
| `--ui-card-warning-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | Its fill |
| `--ui-card-danger-border` | color | `color-mix(in srgb, var(--danger) 40%, transparent)` | `color-mix(in srgb, var(--danger) 40%, transparent)` | A `danger` `Card`'s border |
| `--ui-card-danger-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | Its fill |
| `--ui-card-violet-border` | color | `color-mix(in srgb, var(--violet) 40%, transparent)` | `color-mix(in srgb, var(--violet) 40%, transparent)` | A `violet` `Card`'s border |
| `--ui-card-violet-bg` | color | `var(--bg-elevated)` | `var(--bg-elevated)` | Its fill |
| `--ui-button-dashed-border` | color | `var(--border-strong)` | `var(--border-strong)` | A `dashed` button's dashes |
| `--ui-button-dashed-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `dashed` button's label |
| `--ui-button-dashed-bg` | color | `transparent` | `transparent` | A `dashed` button's fill |
| `--ui-button-default-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `default` button's fill |
| `--ui-button-default-text` | color | `var(--text)` | `var(--text)` | Its label |
| `--ui-button-default-border` | color | `var(--border-strong)` | `var(--border-strong)` | Its border |
| `--ui-button-default-hover-border` | color | `var(--accent)` | `var(--accent)` | Its hover border |
| `--ui-button-default-hover-edge` | color | `var(--accent-edge)` | `var(--accent-edge)` | Its hover `edge` |
| `--ui-button-primary-text` | color | `var(--bg)` | `var(--bg)` | A `primary` button's label |
| `--ui-button-success-text` | color | `var(--bg)` | `var(--bg)` | A `success` button's label |
| `--ui-button-danger-text` | color | `var(--danger)` | `var(--danger)` | A `danger` button's label |
| `--ui-bar-fill` | color | `var(--accent)` | `var(--accent)` | A `BarChart` bar |
| `--ui-bar-track` | color | `var(--bg-muted)` | `var(--bg-muted)` | A `BarChart` bar's track |
| `--ui-link-plain-hover-bg` | color | `var(--bg-muted)` | `var(--bg-muted)` | A `plain` `Link`'s fill on hover |
| `--ui-link-plain-focus-ring` | color | `var(--accent)` | `var(--accent)` | A `plain` `Link`'s focus ring |
| `--radius-sm` | radius | `6px` | `6px` | Small corners (badges, inputs) |
| `--radius-md` | radius | `10px` | `10px` | Buttons and cards |
| `--radius-lg` | radius | `14px` | `14px` | Large panels and dialogs |
| `--font-sans` | font | `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` | `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` | Body text |
| `--font-mono` | font | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | Code and numbers |
| `--font-display` | font | `var(--font-sans)` | `var(--font-sans)` | Headings and display text |
| `--ui-body-size` | size | `0.9rem` | `0.9rem` | Body text size (`Text`) |
| `--ui-body-leading` | line-height | `1.5` | `1.5` | The page's line height, which body text inherits |
| `--ui-button-height-sm` | size | `auto` | `auto` | Minimum height of a `sm` button |
| `--ui-button-height-md` | size | `auto` | `auto` | Minimum height of a `md` (default) button |
| `--ui-button-height-lg` | size | `52px` | `52px` | Minimum height of a `lg` button |
| `--ui-button-radius-sm` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Corners of a `sm` button |
| `--ui-button-radius-md` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Corners of a `md` button |
| `--ui-button-radius-lg` | radius | `var(--radius-md)` | `var(--radius-md)` | Corners of a `lg` button |
| `--ui-button-font-weight-lg` | weight | `700` | `700` | Label weight of a `lg` button |
| `--ui-button-dashed-border-width` | border-width | `2px` | `2px` | A `dashed` button's dashes |
| `--ui-input-height` | size | `auto` | `auto` | Minimum height of a text input, `Select` and `NumberField` (not a text area) |
| `--ui-input-border-width` | border-width | `1px` | `1px` | Border of text inputs and text areas |
| `--ui-input-radius` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Corners of text inputs and text areas |
| `--ui-input-font-size` | size | `0.9rem` | `0.9rem` | Text size of text inputs and text areas |
| `--ui-header-card-radius` | radius | `var(--radius-lg)` | `var(--radius-lg)` | Corners of a `card` `Header` |
| `--ui-header-card-border-width` | border-width | `1px` | `1px` | Border of a `card` `Header` |
| `--ui-header-display-size` | size | `1.55rem` | `1.55rem` | Title size of a `display` `Header` |
| `--ui-header-display-weight` | weight | `650` | `650` | Title weight of a `display` `Header` |
| `--ui-header-display-tracking` | letter-spacing | `-0.015em` | `-0.015em` | Title tracking of a `display` `Header` |
| `--ui-header-display-leading` | line-height | `1.25` | `1.25` | Title line height of a `display` `Header` |
| `--ui-header-lede-size` | size | `0.9rem` | `0.9rem` | Lede (`subtitle`) size of a `display` `Header` |
| `--ui-header-lede-leading` | line-height | `1.5` | `1.5` | Lede line height of a `display` `Header` |
| `--ui-header-eyebrow-font` | font | `var(--font-display)` | `var(--font-display)` | A `Header` eyebrow's font |
| `--ui-header-eyebrow-size` | size | `0.75rem` | `0.75rem` | A `Header` eyebrow's size |
| `--ui-header-eyebrow-weight` | weight | `700` | `700` | A `Header` eyebrow's weight |
| `--ui-avatar-size-sm` | size | `36px` | `36px` | A `sm` `Avatar` |
| `--ui-avatar-size-md` | size | `44px` | `44px` | A `md` (default) `Avatar` |
| `--ui-avatar-size-lg` | size | `64px` | `64px` | A `lg` `Avatar` |
| `--ui-avatar-size-xl` | size | `96px` | `96px` | An `xl` `Avatar` |
| `--ui-avatar-font` | font | `var(--font-display)` | `var(--font-display)` | An `Avatar`'s letters |
| `--ui-avatar-circle-radius` | radius | `50%` | `50%` | Corners of a `circle` (default) `Avatar` |
| `--ui-avatar-square-radius` | radius | `var(--radius-md)` | `var(--radius-md)` | Corners of a `square` `Avatar` |
| `--ui-status-dot-size` | size | `7px` | `7px` | A `StatusDot`'s dot |
| `--ui-navbar-panel-radius` | radius | `var(--radius-lg)` | `var(--radius-lg)` | Corners of a `panel` (default) `NavBar` |
| `--ui-navbar-brand-size` | size | `0.94rem` | `0.94rem` | A `NavBar` brand's size |
| `--ui-navbar-brand-weight` | weight | `700` | `700` | A `NavBar` brand's weight |
| `--ui-navbar-brand-tracking` | letter-spacing | `-0.01em` | `-0.01em` | A `NavBar` brand's tracking |
| `--ui-tabs-pill-radius` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Corners of a `pill` (default) tab |
| `--ui-tabs-underline-width` | border-width | `3px` | `3px` | The active `underline` tab's line |
| `--ui-tabs-underline-weight` | weight | `700` | `700` | The active `underline` tab's label weight |
| `--ui-tabs-segmented-radius` | radius | `var(--radius-md)` | `var(--radius-md)` | Corners of a `segmented` switch |
| `--ui-tabs-chips-radius` | radius | `999px` | `999px` | Corners of a `chips` tab |
| `--ui-tab-bar-height` | size | `64px` | `64px` | A `TabBar`'s height, above the safe-area inset (its spacer's too) |
| `--ui-tab-bar-label-size` | size | `0.7rem` | `0.7rem` | A `TabBar` label's size |
| `--ui-tab-bar-icon-size` | size | `1.4rem` | `1.4rem` | A `TabBar` icon's size |
| `--ui-link-list-row-height` | size | `52px` | `52px` | Minimum height of a `LinkList` row |
| `--ui-link-list-inset-radius` | radius | `var(--radius-lg)` | `var(--radius-lg)` | Corners of an `inset` (default) `LinkList` |
| `--ui-link-list-inset-border-width` | border-width | `1px` | `1px` | Its outer border (`0` for none) |
| `--ui-link-list-icon-size` | size | `auto` | `auto` | A row icon's tile, both sides |
| `--ui-link-list-icon-radius` | radius | `var(--radius-md)` | `var(--radius-md)` | The tile's corners |
| `--ui-link-plain-radius` | radius | `var(--radius-sm)` | `var(--radius-sm)` | A `plain` `Link`'s corners |
| `--ui-image-fallback-radius` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Corners of a missing picture's panel (`Image` `fallback`) |
| `--ui-image-fallback-font-size` | size | `0.75rem` | `0.75rem` | Its label's size |
| `--ui-space-xs` | size | `6px` | `6px` | Spacing step `xs` (`Stack` `gap`) |
| `--ui-space-sm` | size | `10px` | `10px` | Spacing step `sm` (the default `Stack` gap) |
| `--ui-space-md` | size | `16px` | `16px` | Spacing step `md` |
| `--ui-page-padding-inline` | size | `24px` | `24px` | A `Page`'s side padding |
| `--ui-space-lg` | size | `24px` | `24px` | Spacing step `lg` |
| `--ui-space-xl` | size | `32px` | `32px` | Spacing step `xl` |
| `--ui-stack-basis-sm` | size | `12rem` | `12rem` | A `StackItem` with `basis="sm"` |
| `--ui-stack-basis-md` | size | `18rem` | `18rem` | A `StackItem` with `basis="md"` |
| `--ui-stack-basis-lg` | size | `24rem` | `24rem` | A `StackItem` with `basis="lg"` |
| `--ui-grid-gap` | size | `var(--ui-space-md)` | `var(--ui-space-md)` | A `Grid`'s gap |
| `--ui-grid-min-column` | size | `14rem` | `14rem` | The narrowest a `Grid` column gets before the grid drops a column |
| `--ui-grid-min-column-sm` | size | `9rem` | `9rem` | A `minColumn="sm"` `Grid`'s narrowest column |
| `--ui-grid-min-column-lg` | size | `20rem` | `20rem` | A `minColumn="lg"` `Grid`'s narrowest column |
| `--ui-bar-height` | size | `12px` | `12px` | A `BarChart` bar's height |
| `--ui-bar-label-width` | size | `140px` | `140px` | A `BarChart` label's width |

A test (`src/ui/styles/tokens.test.ts`) fails if this table and `tokens.css` differ.

## Variants and breakpoints

**Variants.** A part's looks read `--ui-<part>-*` tokens from the table above; an app sets those in `src/theme.css` rather than asking for a new prop ([looks](ui-kit-theme-app.md#per-part-looks)).

**Breakpoints.** Parts lay out by their container's width, not the viewport's, to fit a phone, a side panel or a card. Kit CSS has no width `@media` query (only `prefers-*` and `print`), and every `@container` condition uses one of these widths (a test holds both). CSS can't read a token in a container condition, so breakpoints are fixed names:

| Name | Width | Used by |
| --- | --- | --- |
| `xs` | `22rem` | `ChoiceTiles`, `FormCodeField`, `BarChart variant="stat"`, `stackBelow` |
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
