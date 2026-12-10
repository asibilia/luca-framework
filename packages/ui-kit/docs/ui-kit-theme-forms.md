# Theme: text, notice and form tokens

The tokens in `src/ui/styles/text-form-tokens.css`, loaded right after `tokens.css`: `Text` sizes and status colours, `List`, the level-2 heading, `Notice`, `Disclosure`, field labels and hints, `FormCodeField`, `FormSubmit`, `ChoiceTiles`, the `track` `SegmentedControl`, `StickyBottomBar`, and round-4 part tokens (`Header`, `Card`, `StatusDot`, `Badge`, small `Button`, `Tabs`). Kinds, scheme blocks and the base tokens are in [ui-kit-theme.md](ui-kit-theme.md); the other parts' tokens in [ui-kit-theme-parts.md](ui-kit-theme-parts.md). How an app uses them: [per-part looks](ui-kit-theme-app.md#per-part-looks).

Every default keeps the kit's look: the text sizes are the body size until an app sets a scale, the disclosure markers are the browser's own triangle, and the choice tile's tick is transparent.

| Token | Kind | Dark | Light | Use |
| --- | --- | --- | --- | --- |
| `--ui-text-danger` | color | `var(--danger)` | `var(--danger)` | `Text variant="danger"` |
| `--ui-text-warning` | color | `var(--warning)` | `var(--warning)` | `Text variant="warning"` |
| `--ui-text-success` | color | `var(--success)` | `var(--success)` | `Text variant="success"` |
| `--ui-notice-info-bg` | color | `var(--accent-soft)` | `var(--accent-soft)` | A `info` `Notice`'s fill |
| `--ui-notice-info-border` | color | `color-mix(in srgb, var(--accent) 35%, transparent)` | `color-mix(in srgb, var(--accent) 35%, transparent)` | Its border |
| `--ui-notice-info-title` | color | `var(--text)` | `var(--text)` | Its title |
| `--ui-notice-info-text` | color | `var(--text-muted)` | `var(--text-muted)` | Its description |
| `--ui-notice-success-bg` | color | `var(--success-soft)` | `var(--success-soft)` | A `success` `Notice`'s fill |
| `--ui-notice-success-border` | color | `color-mix(in srgb, var(--success) 35%, transparent)` | `color-mix(in srgb, var(--success) 35%, transparent)` | Its border |
| `--ui-notice-success-title` | color | `var(--text)` | `var(--text)` | Its title |
| `--ui-notice-success-text` | color | `var(--text-muted)` | `var(--text-muted)` | Its description |
| `--ui-notice-warning-bg` | color | `var(--warning-soft)` | `var(--warning-soft)` | A `warning` `Notice`'s fill |
| `--ui-notice-warning-border` | color | `color-mix(in srgb, var(--warning) 35%, transparent)` | `color-mix(in srgb, var(--warning) 35%, transparent)` | Its border |
| `--ui-notice-warning-title` | color | `var(--text)` | `var(--text)` | Its title |
| `--ui-notice-warning-text` | color | `var(--text-muted)` | `var(--text-muted)` | Its description |
| `--ui-notice-danger-bg` | color | `var(--danger-soft)` | `var(--danger-soft)` | A `danger` `Notice`'s fill |
| `--ui-notice-danger-border` | color | `color-mix(in srgb, var(--danger) 40%, transparent)` | `color-mix(in srgb, var(--danger) 40%, transparent)` | Its border |
| `--ui-notice-danger-title` | color | `var(--text)` | `var(--text)` | Its title |
| `--ui-notice-danger-text` | color | `var(--text-muted)` | `var(--text-muted)` | Its description |
| `--ui-disclosure-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `Disclosure`'s fill |
| `--ui-disclosure-border` | color | `var(--border)` | `var(--border)` | Its border |
| `--ui-field-label-color` | color | `var(--text-muted)` | `var(--text-muted)` | Its colour |
| `--ui-code-field-box-bg` | color | `var(--bg-input)` | `var(--bg-input)` | A box's fill |
| `--ui-field-error-color` | color | `#fca5a5` | `#fca5a5` | A field's error message |
| `--ui-choice-tile-checked-border` | color | `var(--accent)` | `var(--accent)` | The checked tile's border |
| `--ui-choice-tile-checked-bg` | color | `var(--accent-soft)` | `var(--accent-soft)` | The checked tile's fill |
| `--ui-choice-tile-check-color` | color | `transparent` | `transparent` | The tick in the checked tile's corner (`transparent`: none) |
| `--ui-segmented-track-bg` | color | `var(--ui-tabs-segmented-bg)` | `var(--ui-tabs-segmented-bg)` | A `track` `SegmentedControl`'s track |
| `--ui-segmented-thumb-bg` | color | `var(--ui-tabs-segmented-active-bg)` | `var(--ui-tabs-segmented-active-bg)` | Its thumb, on the checked segment |
| `--ui-bottom-bar-bg` | color | `color-mix(in srgb, var(--bg-elevated) 94%, transparent)` | `color-mix(in srgb, var(--bg-elevated) 94%, transparent)` | A `StickyBottomBar`'s fill |
| `--ui-bottom-bar-border` | color | `var(--border-strong)` | `var(--border-strong)` | Its border |
| `--ui-list-marker-color` | color | `var(--text-muted)` | `var(--text-muted)` | A `List` item's bullet or number marker |
| `--ui-card-accent-title` | color | `var(--text)` | `var(--text)` | An `accent` `Card` title's colour |
| `--ui-card-success-title` | color | `var(--text)` | `var(--text)` | A `success` `Card` title's colour |
| `--ui-card-warning-title` | color | `var(--text)` | `var(--text)` | A `warning` `Card` title's colour |
| `--ui-card-danger-title` | color | `var(--text)` | `var(--text)` | A `danger` `Card` title's colour |
| `--ui-card-violet-title` | color | `var(--text)` | `var(--text)` | A `violet` `Card` title's colour |
| `--ui-notice-neutral-bg` | color | `var(--bg-surface)` | `var(--bg-surface)` | A `neutral` `Notice`'s fill |
| `--ui-notice-neutral-border` | color | `var(--border)` | `var(--border)` | Its border |
| `--ui-notice-neutral-title` | color | `var(--text)` | `var(--text)` | Its title |
| `--ui-notice-neutral-text` | color | `var(--text-muted)` | `var(--text-muted)` | Its description |
| `--ui-disclosure-marker-end-color` | color | `var(--text-muted)` | `var(--text-muted)` | A `Disclosure` `marker="end"` marker's colour |
| `--ui-status-dot-offline-text` | color | `var(--text-muted)` | `var(--text-muted)` | An `offline` `StatusDot`'s label |
| `--ui-status-dot-warning-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `warning` `StatusDot`'s label |
| `--ui-status-dot-danger-text` | color | `var(--text-muted)` | `var(--text-muted)` | A `danger` `StatusDot`'s label |
| `--ui-badge-neutral-solid-bg` | color | `var(--text)` | `var(--text)` | A `neutral` `solid` `Badge`'s fill |
| `--ui-badge-neutral-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-badge-info-solid-bg` | color | `var(--accent)` | `var(--accent)` | An `info` `solid` `Badge`'s fill |
| `--ui-badge-info-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-badge-success-solid-bg` | color | `var(--success)` | `var(--success)` | A `success` `solid` `Badge`'s fill |
| `--ui-badge-success-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-badge-warning-solid-bg` | color | `var(--warning)` | `var(--warning)` | A `warning` `solid` `Badge`'s fill |
| `--ui-badge-warning-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-badge-danger-solid-bg` | color | `var(--danger)` | `var(--danger)` | A `danger` `solid` `Badge`'s fill |
| `--ui-badge-danger-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-badge-violet-solid-bg` | color | `var(--violet)` | `var(--violet)` | A `violet` `solid` `Badge`'s fill |
| `--ui-badge-violet-solid-text` | color | `var(--bg)` | `var(--bg)` | Its text |
| `--ui-code-field-box-border` | color | `var(--ui-input-border-color)` | `var(--ui-input-border-color)` | A `FormCodeField` box's border |
| `--ui-code-field-box-failed-border` | color | `var(--ui-code-field-box-border)` | `var(--ui-code-field-box-border)` | A `FormCodeField` box's border while the form is `Failed` or `Rejected` |
| `--ui-field-hint-color` | color | `var(--text-muted)` | `var(--text-muted)` | A field hint's colour |
| `--ui-text-size-xs` | size | `var(--ui-body-size)` | `var(--ui-body-size)` | `Text size="xs"` |
| `--ui-text-size-sm` | size | `var(--ui-body-size)` | `var(--ui-body-size)` | `Text size="sm"` |
| `--ui-text-size-lg` | size | `var(--ui-body-size)` | `var(--ui-body-size)` | `Text size="lg"` |
| `--ui-text-xs-weight` | weight | `inherit` | `inherit` | `Text size="xs"`'s weight |
| `--ui-text-sm-weight` | weight | `inherit` | `inherit` | `Text size="sm"`'s weight |
| `--ui-text-lg-weight` | weight | `inherit` | `inherit` | `Text size="lg"`'s weight |
| `--ui-text-strong-weight` | weight | `600` | `600` | `Text variant="strong"` and `Strong` |
| `--ui-text-mono-font` | font | `var(--font-mono)` | `var(--font-mono)` | `Text variant="mono"` |
| `--ui-heading-2-size` | size | `1.15rem` | `1.15rem` | A level-2 `Heading`'s size |
| `--ui-heading-2-leading` | line-height | `1.3` | `1.3` | Its line height |
| `--ui-heading-2-weight` | weight | `650` | `650` | Its weight |
| `--ui-notice-padding` | size | `14px 16px` | `14px 16px` | A `Notice`'s padding |
| `--ui-notice-radius` | radius | `var(--radius-md)` | `var(--radius-md)` | A `Notice`'s corners |
| `--ui-notice-border-width` | border-width | `1px` | `1px` | A `Notice`'s border |
| `--ui-disclosure-radius` | radius | `var(--radius-sm)` | `var(--radius-sm)` | Its corners |
| `--ui-disclosure-border-width` | border-width | `1px` | `1px` | Its border width |
| `--ui-disclosure-padding-block` | size | `8px` | `8px` | Its summary's top and bottom padding |
| `--ui-disclosure-padding-inline` | size | `12px` | `12px` | Its summary's and body's side padding |
| `--ui-disclosure-summary-size` | size | `1em` | `1em` | Its summary's size |
| `--ui-disclosure-summary-weight` | weight | `600` | `600` | Its summary's weight |
| `--ui-disclosure-marker` | content | `normal` | `normal` | The summary's marker while closed: `normal` (the browser's triangle) or a string (`"+"`) |
| `--ui-disclosure-marker-open` | content | `normal` | `normal` | The marker while open (`details[open]`, no JS) |
| `--ui-field-label-size` | size | `0.78rem` | `0.78rem` | A field label's size |
| `--ui-field-label-weight` | weight | `600` | `600` | Its weight |
| `--ui-field-label-transform` | keyword | `uppercase` | `uppercase` | Its case (`none` keeps the label as written) |
| `--ui-field-label-tracking` | letter-spacing | `0.04em` | `0.04em` | Its tracking |
| `--ui-code-field-font` | font | `var(--font-mono)` | `var(--font-mono)` | A `FormCodeField`'s font; keep it monospace, or the characters leave their boxes |
| `--ui-code-field-font-size` | size | `1.25rem` | `1.25rem` | Its size (four fifths of it in a container under `xs`) |
| `--ui-code-field-box-width` | size | `2.6ch` | `2.6ch` | A box's width, which sets the characters' pitch |
| `--ui-code-field-box-height` | size | `2.4em` | `2.4em` | A box's height |
| `--ui-code-field-box-radius` | radius | `var(--ui-input-radius)` | `var(--ui-input-radius)` | A box's corners |
| `--ui-code-field-box-gap` | size | `0.8ch` | `0.8ch` | The space between boxes; the characters keep the same pitch |
| `--ui-code-field-box-border-width` | border-width | `var(--ui-input-border-width)` | `var(--ui-input-border-width)` | A box's border |
| `--ui-code-field-box-edge-width` | border-width | `var(--ui-code-field-box-border-width)` | `var(--ui-code-field-box-border-width)` | A box's bottom border, for an edge (`4px`) |
| `--ui-choice-tile-padding` | size | `12px 10px` | `12px 10px` | A `ChoiceTiles` tile's padding |
| `--ui-choice-tile-min-height` | size | `auto` | `auto` | A tile's minimum height |
| `--ui-choice-tile-radius` | radius | `var(--radius-md)` | `var(--radius-md)` | A tile's corners |
| `--ui-choice-tile-border-width` | border-width | `var(--ui-input-border-width)` | `var(--ui-input-border-width)` | A tile's border |
| `--ui-choice-tile-edge-width` | border-width | `var(--ui-choice-tile-border-width)` | `var(--ui-choice-tile-border-width)` | A tile's bottom border |
| `--ui-choice-tile-label-size` | size | `0.9rem` | `0.9rem` | A tile name's size |
| `--ui-choice-tile-label-weight` | weight | `650` | `650` | A tile name's weight |
| `--ui-choice-tile-checked-border-width` | border-width | `var(--ui-choice-tile-border-width)` | `var(--ui-choice-tile-border-width)` | The checked tile's border |
| `--ui-choice-tile-checked-edge-width` | border-width | `var(--ui-choice-tile-checked-border-width)` | `var(--ui-choice-tile-checked-border-width)` | The checked tile's bottom border |
| `--ui-segmented-track-padding` | size | `3px` | `3px` | The track's padding |
| `--ui-segmented-track-radius` | radius | `var(--ui-tabs-segmented-radius)` | `var(--ui-tabs-segmented-radius)` | The track's corners |
| `--ui-segmented-thumb-radius` | radius | `calc(var(--ui-tabs-segmented-radius) - 3px)` | `calc(var(--ui-tabs-segmented-radius) - 3px)` | The thumb's corners |
| `--ui-segmented-thumb-shadow` | shadow | `none` | `none` | The thumb's shadow |
| `--ui-segmented-height` | size | `auto` | `auto` | The track's minimum height |
| `--ui-segmented-font-size` | size | `0.85rem` | `0.85rem` | A segment's label size |
| `--ui-segmented-font-weight` | weight | `550` | `550` | A segment's label weight |
| `--ui-segmented-active-font-weight` | weight | `650` | `650` | The checked segment's label weight |
| `--ui-bottom-bar-padding` | size | `10px 16px` | `10px 16px` | Its padding |
| `--ui-bottom-bar-offset` | size | `12px` | `12px` | Its distance from the bottom; above a `TabBar`, `calc(var(--ui-tab-bar-height) + 12px)` |
| `--ui-bottom-bar-radius` | radius | `var(--radius-lg)` | `var(--radius-lg)` | Its corners |
| `--ui-bottom-bar-shadow` | shadow | `0 12px 32px color-mix(in srgb, black 45%, transparent)` | `0 12px 32px color-mix(in srgb, black 45%, transparent)` | Its shadow |
| `--ui-list-gap` | size | `var(--ui-space-xs)` | `var(--ui-space-xs)` | The gap between `ListItem` rows |
| `--ui-list-indent` | size | `1.4em` | `1.4em` | A `List`'s inline start indentation |
| `--ui-list-marker-weight` | weight | `inherit` | `inherit` | A `List` item's bullet or number marker weight |
| `--ui-header-media-gap` | size | `12px` | `12px` | The gap between a `Header`'s `media` and its text block |
| `--ui-header-eyebrow-leading` | line-height | `inherit` | `inherit` | A `Header` eyebrow's line height |
| `--ui-card-gap` | size | `14px` | `14px` | The gap between a `Card`'s heading and children |
| `--ui-card-title-size` | size | `0.98rem` | `0.98rem` | A `Card` title's size |
| `--ui-card-title-weight` | weight | `650` | `650` | A `Card` title's weight |
| `--ui-card-title-tracking` | letter-spacing | `-0.015em` | `-0.015em` | A `Card` title's letter spacing |
| `--ui-status-dot-online-text-weight` | weight | `var(--ui-status-dot-text-weight)` | `var(--ui-status-dot-text-weight)` | An `online` `StatusDot` label's weight |
| `--ui-status-dot-offline-text-weight` | weight | `var(--ui-status-dot-text-weight)` | `var(--ui-status-dot-text-weight)` | An `offline` `StatusDot` label's weight |
| `--ui-status-dot-warning-text-weight` | weight | `var(--ui-status-dot-text-weight)` | `var(--ui-status-dot-text-weight)` | A `warning` `StatusDot` label's weight |
| `--ui-status-dot-danger-text-weight` | weight | `var(--ui-status-dot-text-weight)` | `var(--ui-status-dot-text-weight)` | A `danger` `StatusDot` label's weight |
| `--ui-badge-min-size` | size | `auto` | `auto` | A `Badge`'s minimum width and height (e.g. `22px` for a round count) |
| `--ui-badge-font` | font | `inherit` | `inherit` | A `Badge`'s font family |
| `--ui-button-sm-font-size` | size | `0.78rem` | `0.78rem` | A `sm` button's label size |
| `--ui-button-sm-padding` | size | `5px 10px` | `5px 10px` | A `sm` button's padding |
| `--ui-button-sm-font-weight` | weight | `550` | `550` | A `sm` button's label weight |
| `--ui-button-sm-emphasis-font-weight` | weight | `650` | `650` | A `sm` `primary` or `success` button's label weight |
| `--ui-form-submit-incomplete-opacity` | opacity | `1` | `1` | A `FormSubmit`'s opacity while its form is `:invalid` (while not disabled) |
| `--ui-field-hint-size` | size | `0.78rem` | `0.78rem` | A field hint's size |
| `--ui-tabs-underline-gap` | size | `18px` | `18px` | The gap between `underline` tabs |
| `--ui-tabs-segmented-active-font-weight` | weight | `var(--ui-tabs-segmented-font-weight)` | `var(--ui-tabs-segmented-font-weight)` | The active `segmented` tab's label weight |

A test (`src/ui/styles/tokens.test.ts`) fails if this table and `text-form-tokens.css` differ.
