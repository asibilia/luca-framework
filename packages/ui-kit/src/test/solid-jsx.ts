import { transform } from '@solidjs/compiler'

/**
 * Compiles one Solid JSX module to plain JS with Solid's compiler, for a
 * runtime that has no Solid build step (plain Bun: `bun test`, `bun run`).
 *
 * The published kit keeps its views as `.jsx` (`/view`, `/ui`, and the
 * browser-only `/ui/code-editor`, `/ui/collab-text`, `/live/cursors`,
 * `/live/collab`) so the app's Vite build compiles them with its own Solid
 * settings. Bun can't run Solid JSX on its own; `solid-preload.ts` uses this
 * to compile it on load. Output is server-side (`ssr`, hydratable), which is
 * what a test or script under Bun renders.
 *
 * @param source - the module's JSX source
 * @param path - its file path, for the compiler's source names
 * @returns the compiled JS
 *
 * @example
 * compileSolidJsx({ source: 'export const A = () => <b>hi</b>', path: 'a.jsx' })
 * // 'import { ssr as _$ssr } from "@solidjs/web"; ...'
 */
export function compileSolidJsx({
    source,
    path,
}: {
    source: string
    path: string
}): string {
    const out = transform(source, {
        filename: path,
        generate: 'ssr',
        hydratable: true,
    })
    return typeof out === 'string' ? out : out.code
}
