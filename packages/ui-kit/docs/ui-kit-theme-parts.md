# Theme: part tokens

Each kit part's own tokens in `src/ui/styles/tokens.css`: buttons, inputs, headers, avatars, status dots, badges, cards, popovers, the nav bar, tabs, the tab bar, link lists, links, pictures and bar charts. Kinds, scheme blocks and the base tokens are in [ui-kit-theme.md](ui-kit-theme.md); text, notice and form tokens in [ui-kit-theme-forms.md](ui-kit-theme-forms.md). How an app uses them: [per-part looks](ui-kit-theme-app.md#per-part-looks).

Every default keeps the kit's look. A `color` token has a dark and a light value; any other token has one value, shown in both columns.

| Token | Kind | Dark | Light | Use |
| --- | --- | --- | --- | --- |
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
| `--ui-button-danger-bg` | color | `var(--danger-soft)` | `var(--danger-soft)` | A `danger` button's fill |
| `--ui-button-danger-border` | color | `color-mix(in srgb, var(--danger) 40%, transparent)` | `color-mix(in srgb, var(--danger) 40%, transparent)` | A `danger` button's border |
| `--ui-input-border-color` | color | `var(--border-strong)` | `var(--border-strong)` | Border of text inputs, text areas and code field boxes |
| `--ui-header-back-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `Header` back link's label |
| `--ui-header-back-bg` | color | `transparent` | `transparent` | Its fill (a back pill) |
| `--ui-header-back-border` | color | `transparent` | `transparent` | Its border |
| `--ui-status-dot-online-text` | color | `var(--text-muted)` | `var(--text-muted)` | An `online` `StatusDot`'s label |
| `--ui-card-edge-color` | color | `var(--border)` | `var(--border)` | A default `Card`'s border (a toned card keeps its tone's) |
| `--ui-card-muted-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `muted` `Card`'s fill |
| `--ui-card-muted-border` | color | `transparent` | `transparent` | A `muted` `Card`'s border |
| `--ui-popover-trigger-bg` | color | `var(--ui-button-default-bg)` | `var(--ui-button-default-bg)` | An icon `Popover` trigger's fill |
| `--ui-popover-trigger-border` | color | `var(--ui-button-default-border)` | `var(--ui-button-default-border)` | Its border |
| `--ui-tabs-underline-active-text` | color | `var(--ui-tabs-underline-color)` | `var(--ui-tabs-underline-color)` | The active `underline` tab's label |
| `--ui-link-color` | color | `var(--accent)` | `var(--accent)` | A default `Link`'s colour |
| `--ui-bar-value-color` | color | `var(--text-muted)` | `var(--text-muted)` | A `BarChart` value's colour |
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
| `--ui-bar-height` | size | `12px` | `12px` | A `BarChart` bar's height |
| `--ui-bar-label-width` | size | `140px` | `140px` | A `BarChart` label's width |
| `--ui-button-lg-font-size` | size | `1.06rem` | `1.06rem` | A large button's label size |
| `--ui-button-lg-padding-block` | size | `12px` | `12px` | A large button's padding above and below its label (with the label, its height) |
| `--ui-button-gap` | size | `0` | `0` | The gap between a button's icon and label when it lays out as flex (`fullWidth`, `LinkButton`); `0` keeps an inline button's look |
| `--ui-input-padding-inline` | size | `11px` | `11px` | Side padding of text inputs and text areas |
| `--ui-header-eyebrow-tracking` | letter-spacing | `0.08em` | `0.08em` | A `Header` eyebrow's tracking |
| `--ui-header-gap` | size | `6px` | `6px` | The gap between a `Header`'s eyebrow, title and subtitle |
| `--ui-header-back-height` | size | `auto` | `auto` | Its minimum height |
| `--ui-header-back-padding-inline` | size | `0` | `0` | Its side padding |
| `--ui-header-back-border-width` | border-width | `0` | `0` | Its border (`0` for none) |
| `--ui-header-back-radius` | radius | `0` | `0` | Its corners |
| `--ui-header-back-font-size` | size | `0.85rem` | `0.85rem` | Its label's size |
| `--ui-header-back-font-weight` | weight | `inherit` | `inherit` | Its label's weight (`inherit`: the header's) |
| `--ui-avatar-font-size-sm` | size | `0.85rem` | `0.85rem` | A `sm` `Avatar`'s letters |
| `--ui-avatar-font-size-md` | size | `1rem` | `1rem` | A `md` `Avatar`'s letters |
| `--ui-avatar-font-size-lg` | size | `1.5rem` | `1.5rem` | A `lg` `Avatar`'s letters |
| `--ui-avatar-font-size-xl` | size | `2.25rem` | `2.25rem` | An `xl` `Avatar`'s letters |
| `--ui-status-dot-text-weight` | weight | `inherit` | `inherit` | A `StatusDot` label's weight |
| `--ui-badge-font-size` | size | `0.74rem` | `0.74rem` | A `Badge`'s size |
| `--ui-badge-font-weight` | weight | `600` | `600` | A `Badge`'s weight |
| `--ui-badge-padding` | size | `3px 9px` | `3px 9px` | A `Badge`'s padding |
| `--ui-card-padding` | size | `18px 20px` | `18px 20px` | A `Card`'s padding |
| `--ui-card-radius` | radius | `var(--radius-lg)` | `var(--radius-lg)` | A `Card`'s corners |
| `--ui-card-edge-width` | border-width | `1px` | `1px` | A `Card`'s bottom border |
| `--ui-card-muted-radius` | radius | `var(--ui-card-radius)` | `var(--ui-card-radius)` | A `muted` `Card`'s corners |
| `--ui-card-muted-title-size` | size | `var(--ui-card-title-size)` | `var(--ui-card-title-size)` | A `muted` `Card` title's size |
| `--ui-card-muted-title-weight` | weight | `var(--ui-card-title-weight)` | `var(--ui-card-title-weight)` | A `muted` `Card` title's weight |
| `--ui-popover-trigger-size` | size | `1.1rem` | `1.1rem` | An icon `Popover` trigger's icon size |
| `--ui-navbar-padding-block` | size | `12px` | `12px` | A `NavBar`'s top and bottom padding |
| `--ui-navbar-padding-inline` | size | `18px` | `18px` | A `NavBar`'s side padding |
| `--ui-tabs-underline-inactive-weight` | weight | `550` | `550` | An inactive `underline` tab's label weight |
| `--ui-tabs-underline-font-size` | size | `0.85rem` | `0.85rem` | An `underline` tab's label size |
| `--ui-tabs-underline-padding-block` | size | `8px` | `8px` | An `underline` tab's top and bottom padding (`padding-block`: one or two lengths, e.g. `12px 10px`) |
| `--ui-tabs-underline-padding-inline` | size | `2px` | `2px` | An `underline` tab's side padding |
| `--ui-tabs-segmented-width` | size | `auto` | `auto` | A `segmented` switch's width (`100%` fills its row) |
| `--ui-tabs-segmented-font-size` | size | `0.85rem` | `0.85rem` | A `segmented` tab's label size |
| `--ui-tabs-segmented-font-weight` | weight | `550` | `550` | A `segmented` tab's label weight |
| `--ui-tabs-segmented-shadow` | shadow | `none` | `none` | The chosen side's shadow |
| `--ui-link-list-row-padding-inline` | size | `14px` | `14px` | A `LinkList` row's side padding |
| `--ui-link-list-row-gap` | size | `12px` | `12px` | The gap between a row's icon, text and chevron |
| `--ui-link-list-label-size` | size | `1em` | `1em` | A row label's size |
| `--ui-link-list-label-weight` | weight | `600` | `600` | A row label's weight |
| `--ui-link-list-hint-size` | size | `0.82rem` | `0.82rem` | A row hint's size |
| `--ui-link-weight` | weight | `inherit` | `inherit` | A default `Link`'s weight |
| `--ui-link-size` | size | `1em` | `1em` | A default `Link`'s size |
| `--ui-link-decoration` | keyword | `underline` | `underline` | A default `Link`'s underline (`none` drops it) |
| `--ui-bar-row-gap` | size | `10px` | `10px` | The gap between `BarChart` rows |
| `--ui-bar-text-size` | size | `0.83rem` | `0.83rem` | A `BarChart` row's text size |
| `--ui-bar-value-font` | font | `var(--font-mono)` | `var(--font-mono)` | A `BarChart` value's font |
| `--ui-bar-fill-radius` | radius | `999px` | `999px` | A `BarChart` track's corners |

A test (`src/ui/styles/tokens.test.ts`) fails if this table and `tokens.css` differ.
