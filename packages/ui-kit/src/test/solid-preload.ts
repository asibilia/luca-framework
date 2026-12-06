import { plugin } from 'bun'

import { compileSolidJsx } from './solid-jsx.ts'

/**
 * A Bun preload that compiles Solid JSX (`.jsx`) as it loads, so plain Bun
 * can import the kit's view subpaths from the published package.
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
 * It needs `@solidjs/compiler` (an optional peer dependency of the kit).
 */
plugin({
    name: 'ui-kit-solid-jsx',
    setup(build) {
        build.onLoad({ filter: /\.jsx$/ }, async ({ path }) => ({
            contents: compileSolidJsx({
                source: await Bun.file(path).text(),
                path,
            }),
            loader: 'js',
        }))
    },
})
