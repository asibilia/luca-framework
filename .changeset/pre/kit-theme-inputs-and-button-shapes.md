---
"@alecsibilia/ui-kit": patch
---

Text inputs, text areas, the active tab and the bottom bar now follow the light and dark theme: they draw from tokens instead of fixed dark colors, so a light page no longer shows a black input or a sky-blue tab border. A new `--bg-input` token sets a text field's background (dark `#090c11`, as before; light `#ffffff`). `Button` and `SubmitButton` gain `size: 'lg'` (a 52 px call to action), `fullWidth`, and `edge`, a 3 px darker bottom border colored by the new `--accent-edge` token on primary buttons (`--border-strong` on default, `--danger` on danger). Existing buttons and dark-mode pages look the same.
