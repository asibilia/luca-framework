---
"@alecsibilia/ui-kit": patch
---

#956: `Header` gains `variant` (`card`, the default and today's look, or `plain`), `size` (`md` or `display`), `eyebrow`, and a `back` link with `onBack`; today's props render today's markup. New `/ui` parts `Avatar` (`initial`, `label`, `size` `sm`–`xl`, `variant` `circle` or `square`, `href`) and `StatusDot` (`tone` `online`, `offline`, `warning` or `danger`), and `Badge tone="strong"` (its own `BadgeTone`; `Tone` is unchanged). Every look reads a new theme token: `--ui-header-*`, `--ui-avatar-*`, `--ui-status-dot-*`, `--ui-badge-strong-*`; the guide's token kinds gain `letter-spacing` and `line-height`. The choice tiles drop to one column by their container's width (`@container`), not the viewport's.
