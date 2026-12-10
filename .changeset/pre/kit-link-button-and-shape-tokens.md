---
'@alecsibilia/ui-kit': patch
---

#953: `LinkButton` (`/ui`), a real `<a href>` drawn as a button (`onNavigate` for a plain click); `FormSubmit` takes `size`, `fullWidth` and `edge`; a `success` variant on `Button`, `SubmitButton`, `LinkButton` and `FormSubmit` (one `ButtonVariant`, exported with `ButtonShape`), with a new `--success-edge` token. Button shape tokens `--ui-button-height-{sm,md,lg}`, `--ui-button-radius-{sm,md,lg}` and `--ui-button-font-weight-lg`, whose defaults keep today's look. From #954: input shape tokens `--ui-input-height`, `--ui-input-border-width`, `--ui-input-radius` and `--ui-input-font-size` (a text area's text is now the input's 0.9rem, was 0.85rem); `Form` takes `errorTitle` and `layout="inline"`; `FormField` takes `maxLength`, `inputMode`, `autocapitalize`, `spellcheck` and `placeholder`. `/test` gains `renderHtmlAsync` and a `locals` option, so a kit `Form` renders in a test. The theme guide's token kinds gain `size`, `weight` and `border-width`.
