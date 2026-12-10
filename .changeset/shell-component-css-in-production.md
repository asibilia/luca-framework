---
'@alecsibilia/ui-kit': patch
---

Every app component's `.component.css` is now in the production CSS, so a component only the shell (`src/app.tsx`) renders is styled on every page (#979). A build's client CSS held only what the islands and pages import; the shell runs only on the server, so its components' CSS applied under `vite dev` but never shipped. The Vite plugin now `@import`s every `src/components/**/*.component.css`, then `src/theme.css` (#975), at the end of the kit's `styles.css`, the stylesheet every page links. The CSP is unchanged.
