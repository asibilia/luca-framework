import { plugin } from 'bun'

import { transform } from '@solidjs/compiler'

/** Which Solid output to compile: server markup (`ssr`) or browser DOM (`dom`). */
export type SolidOutput = 'ssr' | 'dom'

/**
 * Compiles one Solid JSX module to plain JS with Solid's compiler, for a
 * runtime that has no Solid build step (plain Bun: `bun test`, `bun run`).
 *
 * The published kit keeps its views as `.jsx` (`/view`, `/ui`, and the
 * browser-only `/ui/code-editor`, `/ui/collab-text`, `/live/cursors`,
 * `/live/collab`) so the app's Vite build compiles them with its own Solid
 * settings. Bun can't run Solid JSX on its own; `solid-preload.ts` uses this
 * to compile it on load. Output is server-side (`ssr`, hydratable) unless
 * `generate` says `dom` (what `dom-preload.ts` asks for).
 *
 * @param source - the module's JSX source
 * @param path - its file path, for the compiler's source names
 * @param generate - `ssr` (the default) or `dom`
 * @returns the compiled JS
 *
 * @example
 * compileSolidJsx({ source: 'export const A = () => <b>hi</b>', path: 'a.jsx' })
 * // 'import { ssr as _$ssr } from "@solidjs/web"; ...'
 */
export function compileSolidJsx({
    source,
    path,
    generate = 'ssr',
}: {
    source: string
    path: string
    generate?: SolidOutput
}): string {
    const out = transform(source, {
        filename: path,
        generate,
        hydratable: generate === 'ssr',
    })
    return typeof out === 'string' ? out : out.code
}

/**
 * Registers a Bun plugin that compiles Solid JSX (`.jsx` and `.tsx`) as it
 * loads. A `.tsx` module keeps its TypeScript through Solid's compiler, so
 * Bun loads the result as `ts`.
 *
 * @param generate - `ssr` for server markup, `dom` for the browser build
 * @param rewrite - an optional last step over each compiled module
 */
export function registerSolidJsx({
    generate,
    rewrite = (code) => code,
}: {
    generate: SolidOutput
    rewrite?: (code: string, path: string) => string
}) {
    plugin({
        name: `ui-kit-solid-jsx-${generate}`,
        setup(build) {
            build.onLoad({ filter: /\.[jt]sx$/ }, async ({ path }) => ({
                contents: rewrite(
                    compileSolidJsx({
                        source: await Bun.file(path).text(),
                        path,
                        generate,
                    }),
                    path
                ),
                loader: path.endsWith('.tsx') ? 'ts' : 'js',
            }))
        },
    })
}
