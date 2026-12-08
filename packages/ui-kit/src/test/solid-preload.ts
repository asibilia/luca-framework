import { registerSolidJsx } from './solid-jsx.ts'

/**
 * A Bun preload that compiles Solid JSX (`.jsx` and `.tsx`) as it loads, so
 * plain Bun can import the kit's view subpaths from the published package,
 * and an app's views in a `renderHtml` test.
 *
 * An app's Vite build doesn't need it: the Solid plugin compiles the kit.
 * Add it where Bun imports a view without Vite, such as `bun test`:
 *
 * ```toml
 * # bunfig.toml
 * [test]
 * preload = ["@alecsibilia/ui-kit/test/solid-preload"]
 * ```
 *
 * It compiles server-side (`ssr`) output and needs `@solidjs/compiler` (an
 * optional peer dependency of the kit). A view probe uses
 * `test/dom-preload` instead, for the browser build.
 */
registerSolidJsx({ generate: 'ssr' })
