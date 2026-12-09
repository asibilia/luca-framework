---
"@alecsibilia/ui-kit": patch
---

`vite dev` no longer crashes islands with "React is not defined": the kit's Vite plugin keeps `@alecsibilia/ui-kit` out of Vite's dep optimiser in every environment, so the kit's shipped `.jsx` goes through the app's Solid compiler instead of being pre-bundled with React's JSX transform. A route page's own CSS (the `*.component.css` its components import) now reaches the page's `<head>` on the first server response: `createRoutePages` names each page module to Solid's `lazy` by its `$$moduleUrl`, which a page under `<NoHydration>` needs before Solid asks the asset manifest for its CSS, in `vite dev` and in a build alike.
