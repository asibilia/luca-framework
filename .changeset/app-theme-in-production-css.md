---
'@alecsibilia/ui-kit': patch
---

An app's `src/theme.css` is now in the production CSS, right after the kit's styles (#975). The Vite plugin `@import`s it at the end of the kit's `styles.css`, so it ships in the same built stylesheet. Before, only `src/document.tsx` imported it, which runs only on the server, so the theme applied under `vite dev` but not in a build, `ui-kit preview` or a deploy. The CSP is unchanged.
