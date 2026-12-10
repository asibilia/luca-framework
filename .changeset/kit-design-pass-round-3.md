---
"@alecsibilia/ui-kit": patch
---

Design pass round 3 (#973): more of each part's look is a token, every default today's look (text, notices, disclosures, field labels and inputs, code boxes, choice tiles, segmented controls, tabs, link lists, links, badges, cards, the header, avatars, status dots, the page's padding, buttons, bar charts and the bottom bar). New props: `Text` `size` and its `danger`, `warning` and `success` variants; `Notice` `icon` and `announce`; `Card tone="muted"`; `Bleed`; `LinkListItem` `badge` and `trailing`; `ChoiceTileOption.span`; `SegmentedControl` `variant="track"`; `hideLabel` and `optional` on every field; `Form` `errorTitle` by error tag. Three icons (`plus`, `minus`, `more-vertical`), a `2xs` breakpoint for one-column choice tiles, counted tabs named "label count", no broken-image icon in Chromium with JS off, and `ui-kit preview --media-origin` for local pictures on a preview.
