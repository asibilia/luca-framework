# Theme: part looks, the app's file and the visitor's choice

Which tokens each part's looks read, how an app sets its own token values, and how a visitor's light, dark or auto choice is kept. The tokens themselves, their dark and light values and the part looks are in the [theme guide](ui-kit-theme.md). Back to the [kit README](../README.md).

## Button shapes

`Button`, `SubmitButton` and `LinkButton` (from `/ui`) and `FormSubmit` (from `/view`) take one `variant` (`ButtonVariant`: `'default'`, `'primary'`, `'danger'`, `'ghost'`, `'success'` or `'dashed'`) and three shape props (`ButtonShape`), all optional and off by default:

- `size`: `'sm'`, `'md'` (the default) or `'lg'`, a 52 px call to action (`.ui-button--lg`).
- `fullWidth`: the button fills its container's width (`.ui-button--full`).
- `edge`: a 3 px bottom border in a darker color, so the button looks pressable (`.ui-button--edge`). Its color is a token: `--accent-edge` on `primary`, `--success-edge` on `success`, `--border-strong` on `default` and `ghost`, `--danger` on `danger`. On hover a `default` button's whole border colours, the edge from `--ui-button-default-hover-edge` and the rest from `--ui-button-default-hover-border`; the other variants keep their edge color. On `dashed` it is ignored (no class is added): the dashes go all round.

`dashed` is a dashed outline for an "add one" row, such as an "Add a BLOCK" `LinkButton` with `fullWidth`. It reads `--ui-button-dashed-border` (the dashes' colour), `--ui-button-dashed-border-width`, `--ui-button-dashed-text` and `--ui-button-dashed-bg`; on hover its dashes and label brighten.

An app gives its primary button its own edge by setting `--accent` and `--accent-edge` in `src/theme.css`, for example a red `--accent: #d7261e` with `--accent-edge: #a51d16`. The label on `primary`, `success` and `danger` reads `--ui-button-primary-text`, `--ui-button-success-text` and `--ui-button-danger-text` (`var(--bg)`, `var(--bg)` and `var(--danger)`): on a red accent in dark mode, set `--ui-button-primary-text: #fff` so the label stays white.

Each size reads its own height, radius and (for `lg`) weight tokens, `--ui-button-height-*`, `--ui-button-radius-*` and `--ui-button-font-weight-lg`; their defaults are the kit's look. An app sets them in `src/theme.css` like any token, for example `--ui-button-height-md: 36px; --ui-button-radius-md: 8px; --ui-button-font-weight-lg: 800`. `LinkButton` is a real `<a href>` with the same classes, so a call to action that goes somewhere works with JS off.

Text inputs (`.ui-input`, which `Select` and `NumberField` share) and text areas (`.ui-textarea`) read `--ui-input-border-width`, `--ui-input-radius` and `--ui-input-font-size`; only a text input reads `--ui-input-height` (a text area keeps its 84 px minimum). Their background stays `--bg-input`. The kit `Form`'s code boxes (`FormCodeField`) and choice tiles (`ChoiceTiles`) read the same border width and radius tokens (`src/ui/styles/fields.css`).

`Header`, `Avatar`, `StatusDot` and the strong `Badge` read `--ui-header-*`, `--ui-avatar-*`, `--ui-status-dot-*` and `--ui-badge-strong-*` (`src/ui/styles/display.css`); for a large page title, `--ui-header-display-size: 2.25rem; --ui-header-display-weight: 900;`. An `Avatar`'s letters use `--ui-avatar-font` (the display font); for body-font letters, `--ui-avatar-font: var(--font-sans)`.

## Per-part looks

A visual part picks its look with `variant` (or `size`, `tone`) from a closed union, and each look reads its own tokens, named `--ui-<part>-<variant>-*` (or shared ones such as `--ui-space-*`), all in the theme guides' tables ([base](ui-kit-theme.md#tokens), [parts](ui-kit-theme-parts.md), [text and forms](ui-kit-theme-forms.md)). An app retunes a look in `src/theme.css`, not with its own CSS, and a look it wants is a token it sets there, not a new part, prop or variant (`ui-kit-rules.md`, "Expose a token, don't add a part"). The part sheets (`fields.css`, `display.css`, `navigation.css`, `layout.css`) hold no color literal and define no token.

- **Page.** `Page`'s side padding is `--ui-page-padding-inline` (24 px). The page fills its parent's width up to its maximum, in a flex parent too.
- **Body text.** `Text` reads `--ui-body-size`, and the page's line height, which body text inherits, is `--ui-body-leading` (16 px text on a 23 px line: `--ui-body-size: 1rem; --ui-body-leading: 23px`).
- **Card tones.** `Card`'s `tone` (`accent`, `success`, `warning`, `danger`, `violet`) reads `--ui-card-<tone>-border` and `--ui-card-<tone>-bg`. The fills default to `--bg-elevated`, the plain card's, and the borders to the tone's colour mixed with transparent.
- **Chips.** A `chips` tab reads `--ui-tabs-chips-bg`, `-text` and `-border`; the active one `--ui-tabs-chips-active-bg`, `-active-text` and `-active-border`. For a black chip with white text, set the active fill and border to `var(--text)` and the text to `var(--bg)`.
- **Default buttons.** A `default` button reads `--ui-button-default-bg`, `--ui-button-default-text` and `--ui-button-default-border` (a white Sign in button: `--ui-button-default-bg: #fff; --ui-button-default-text: #0f172a`).
- **Link lists.** An `inset` `LinkList`'s outer border is `--ui-link-list-inset-border-width` (`0` for rows with no box). A row's icon reads `--ui-link-list-icon-color`; give it `--ui-link-list-icon-size` (such as `40px`), `--ui-link-list-icon-bg` and `--ui-link-list-icon-radius` and it is a coloured tile. Every row's tile is the same colour.
- **Plain links.** `Link variant="plain"` wraps a whole row: it inherits its colour, has no underline, and reads `--ui-link-plain-hover-bg`, `--ui-link-plain-focus-ring` and `--ui-link-plain-radius`.
- **NavBar brand.** The brand text reads `--ui-navbar-brand-size`, `--ui-navbar-brand-weight` and `--ui-navbar-brand-tracking`.
- **Grid density.** Every `Grid` reads `--ui-grid-min-column`. For two densities on one page (a row of small stat tiles above wider cards), a `Grid` with `2`, `3`, `4` or `auto` takes `minColumn` `sm` or `lg`, which use `--ui-grid-min-column-sm` or `-lg` for that grid only.
- **Text.** `Text`'s `size` (`xs`, `sm`, `md`, `lg`) reads `--ui-text-size-<step>` and `--ui-text-<step>-weight`; every step is the body size until an app sets a scale (`--ui-text-size-xs: 12px; --ui-text-xs-weight: 700`). `variant` `danger`, `warning` and `success` read `--ui-text-<status>`; `strong` reads `--ui-text-strong-weight`, `mono` `--ui-text-mono-font`. A level-2 heading (a `Section` title) reads `--ui-heading-2-size`, `-leading` and `-weight`; the `Header` title keeps its own tokens. `Section`'s gap under its title is `--ui-section-gap`, and `Page`'s top and bottom padding `--ui-page-padding-top` and `-bottom`. `--ui-scrollbar-width: none` and `--ui-scrollbar-strip-width: none` hide every kit scrollbar (the page's, tables', code blocks', logs' and a tab strip's) with no gutter; they still scroll by touch, wheel and keys. A `Header`'s gap between eyebrow, title and subtitle is `--ui-header-gap`; a large button's label `--ui-button-lg-font-size`, and its height comes from that and `--ui-button-lg-padding-block`.
- **Notices.** `Notice` reads `--ui-notice-padding`, `-radius` and `-border-width`, and per tone `--ui-notice-<tone>-bg`, `-border`, `-title` and `-text` (gold is the app's `warning` tone). `icon` draws a kit icon before the title (none by default). A `danger` notice is an alert (`role="alert"`); `announce="none"` keeps a static one quiet, and `announce="alert"` announces any tone.
- **Disclosures.** `Disclosure` reads `--ui-disclosure-bg`, `-border`, `-radius`, `-border-width`, `-padding-block`, `-padding-inline`, `-summary-size` and `-summary-weight`. Its marker is `--ui-disclosure-marker` while closed and `--ui-disclosure-marker-open` while open (from `details[open]`, no JS): `normal` is the browser's triangle, a string replaces it (`"+ "` and `"− "`).
- **Cards.** Every `Card` reads `--ui-card-padding` and `--ui-card-radius`; its bottom border is `--ui-card-edge-width` (1 px; 3 px for an edge, as edge buttons have) in `--ui-card-edge-color` on a default card (a toned card keeps its tone's border). `tone="muted"` is a quiet fill with no edge: `--ui-card-muted-bg`, `-border`, `-radius`, and its title's `--ui-card-muted-title-size` and `-weight`.
- **Bleed.** `Bleed` cancels the page's side padding, so its children reach the page column's edges. It stays inside `Page`'s maximum width: on a wide screen it reaches the column's edges, not the window's.
- **Form fields.** Field labels read `--ui-field-label-size`, `-weight`, `-color`, `-transform` (`none` keeps the label as written) and `-tracking`; inputs and text areas `--ui-input-padding-inline` and `--ui-input-border-color`. Every form field takes `hideLabel` (the label kept for screen readers) and `optional`, the app's word ("Optional") drawn after the label. `FormCodeField` reads `--ui-code-field-font` (keep it monospace: the boxes and characters share its pitch), `-font-size`, `-box-width`, `-box-height`, `-box-radius`, `-box-bg`, `-box-gap`, `-box-border-width` and `-box-edge-width` (a thicker bottom border); a field's error message reads `--ui-field-error-color`. A `Form`'s `errorTitle` is one string or a title per error tag (`{ RateLimited: "Too many tries" }`, also `ValidationFailed` and `Unexpected`), for a JS submit and a no-JS post alike.
- **Choice tiles.** A tile reads `--ui-choice-tile-padding`, `-min-height`, `-radius`, `-border-width`, `-edge-width`, `-label-size` and `-label-weight`; the checked one `-checked-border`, `-checked-bg`, `-checked-border-width`, `-checked-edge-width`, and a CSS tick in `-check-color` (transparent by default). An option with `span: 'full'` spans its row. Tiles drop to one column in a container under the `2xs` breakpoint (20rem).
- **Segmented controls.** `SegmentedControl` and `FormSegmentedControl` take `variant` `chips` (the default) or `track`: one track (`--ui-segmented-track-bg`, `-track-padding`, `-track-radius`, `-height`) whose segments share its width, the checked one a thumb (`--ui-segmented-thumb-bg`, `-thumb-shadow`, `-thumb-radius`), labels `--ui-segmented-font-size`, `-font-weight` and `-active-font-weight`. `segmented` `Tabs` read `--ui-tabs-segmented-width` (`100%` spans the row), `-font-size`, `-font-weight` and `-shadow`; `underline` tabs `--ui-tabs-underline-font-size`, `-inactive-weight`, `-padding-block`, `-padding-inline` and `-active-text`. A tab, filter chip or tab bar item with a count is named "label count" ("Party 6").
- **Link list rows.** Rows read `--ui-link-list-row-padding-inline` (`0` puts them on the page's edge), `-row-gap`, `-label-size`, `-label-weight` and `-hint-size`. An item's `badge` (`{ label, tone }`) is a `Badge` before the chevron; `trailing: 'none'` drops the chevron.
- **Small parts.** `Badge` reads `--ui-badge-font-size`, `-font-weight` and `-padding`; the default `Link` `--ui-link-color`, `-weight`, `-size` and `-decoration`; `StatusDot`'s label `--ui-status-dot-text-weight`, and an `online` one's `--ui-status-dot-online-text`; `Avatar`'s letters `--ui-avatar-font-size-<size>`; `NavBar` `--ui-navbar-padding-block` and `-inline`; an icon `Popover` trigger `--ui-popover-trigger-size`, `-bg` and `-border` (transparent ones make it a bare icon); a `danger` button `--ui-button-danger-bg` and `-border`. `--ui-button-gap` spaces a flex button's icon and word (`fullWidth`, `LinkButton`; `plus`, `minus` and `more-vertical` are kit icons). A `Header`'s eyebrow tracking is `--ui-header-eyebrow-tracking`, and its back link becomes a pill with `--ui-header-back-height`, `-padding-inline`, `-bg`, `-border`, `-border-width`, `-radius`, `-text`, `-font-size` and `-font-weight`.
- **Bottom bar.** `StickyBottomBar` reads `--ui-bottom-bar-bg`, `-border`, `-padding`, `-radius`, `-shadow` and `-offset`, its distance from the bottom. Inside a `Form` it pins the submit; above a `TabBar`, set `--ui-bottom-bar-offset: calc(var(--ui-tab-bar-height) + 12px)`.
- **Stat bars.** `BarChart`'s bars read `--ui-bar-fill`, `--ui-bar-track` and `--ui-bar-height`, its labels `--ui-bar-label-width`. `variant="stat"` draws a stat row (label, bar, the app's `valueText`, such as `45 / 255`), whose label and value share a line above the bar in an `xs` container; its rows read `--ui-bar-row-gap`, `--ui-bar-text-size`, `--ui-bar-value-font`, `--ui-bar-value-color` and `--ui-bar-fill-radius`.

## The app's theme: `src/theme.css`

An app sets its token values in one file, `src/theme.css`. `src/document.tsx` imports it after its `@alecsibilia/ui-kit/ui` import, so it loads after the kit's `styles.css`; lint (`ui-kit/layer-imports`) fails if any other file imports it. App component classes don't go here.

```css
:root { --app-brand: #f59e0b; }
:root, html[data-theme="dark"] { --accent: #2dd4bf; }
@media (prefers-color-scheme: light) {
    :root:not([data-theme="dark"]) { --accent: #0f766e; }
}
html[data-theme="light"] { --accent: #0f766e; }
```

`ui-kit check` fails if the file holds anything but (comments aside):

- `:root`, `html[data-theme="light"]` and `html[data-theme="dark"]` blocks (or a comma list of them) of custom properties;
- `@media (prefers-color-scheme: light)` or `(prefers-color-scheme: dark)` blocks of `:root`, `:root:not([data-theme="light"])` and `:root:not([data-theme="dark"])` blocks of custom properties, to set light and dark values as `tokens.css` does;
- custom properties that are a token in a theme guide's table ([base](ui-kit-theme.md), [parts](ui-kit-theme-parts.md), [forms](ui-kit-theme-forms.md)) or start with `--app-`;
- `@font-face`, each `src` `url()` relative, `data:`, or on a `font` host in `src/security.ts`;
- `@import` of an `https://` URL on a `style` host in `src/security.ts`.

## The visitor's choice

`ThemeChoice` (from `/logic`) is exactly `'light' | 'dark' | 'auto'`. `auto` means follow the system's light or dark setting: no cookie and no `data-theme` on `html`, so `prefers-color-scheme` decides.

- **The cookie.** The choice is the kit cookie `ui_theme`, `light` or `dark`; absent means `auto`. `themeOfCookieHeader(header)` from `/logic` parses a `Cookie` header to `'light'`, `'dark'` or `undefined` (any other value, a malformed header or no header).
- **The page.** `DocumentShell` reads the current request's cookie and writes `data-theme="light"` or `data-theme="dark"` on `html`; with no choice it writes none. The app's `src/document.tsx` doesn't change.
- **Saving it, JS off too.** `themeCookie({ url, theme })` from `/server` gives the `Set-Cookie` value for a mutation's `ResponseCookies`: `light` and `dark` set the cookie for a year (`Max-Age=31536000`), `auto` clears it (`Max-Age=0`). `url` (the request's URL) decides only `Secure`, as for the session cookie: a plain `http:` request to `localhost`, `127.0.0.1` or `[::1]` gets none. The cookie is never `HttpOnly`. With JS off, the kit `Form` post's redirect is a full load, which reads the new cookie.
- **The open page, JS on.** After the mutation, `html[data-theme]` would stay stale until the next load, so the model returns the kit Command `applyTheme({ theme })` from `update` on the mutation's `Ok`. It sets `data-theme` to `light` or `dark`, or removes it for `auto`. It writes no cookie.
- Where else the app keeps the choice (an account, say) is the app's.

```ts
// server program
const setTheme = ({ theme }: { readonly theme: ThemeChoice }) =>
    Effect.gen(function* () {
        const cookies = yield* ResponseCookies
        yield* cookies.set(themeCookie({ url: cookies.requestUrl, theme }))
    })

// model
ThemeSaved: (msg) => [model, [applyTheme({ theme: msg.theme })]]
```
