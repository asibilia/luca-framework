---
"@alecsibilia/ui-kit": patch
---

#958: `Stack` is the kit's one flex part: `gap` gains `none` and `xl`, `align` gains `end` and `baseline`, `justify` gains `center` and `around`, and new `wrap` and `stackBelow` (a row that becomes a column in a narrow container); new `StackItem` sizes a child (`grow`, `shrink`, `basis`). `Grid` with `2`, `3` or `4` now drops columns by its own width instead of the viewport's (`--ui-grid-min-column`), and gains `columns="auto"`; `planner` and `arch` switch by container query. Kit CSS has no width `@media` query any more (`.ui-page` is an inline-size container; a test stops new ones), and every `@container` condition uses a named breakpoint (`xs` 22rem, `sm` 36rem, `md` 48rem, `lg` 60rem). New tokens `--ui-space-*`, `--ui-stack-basis-*`, `--ui-grid-gap` and `--ui-grid-min-column`; the theme guide and the rules' owner decisions (2026-12-09) write down the variant convention and container queries.
