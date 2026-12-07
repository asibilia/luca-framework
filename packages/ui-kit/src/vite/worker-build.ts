import type { Plugin } from 'vite'

/**
 * The Vite build steps that make the app's Worker (`uiKit` adds them):
 *
 * - `workerServerBuild`: the ssr build's only input is the app's Worker
 *   entry (which imports `virtual:solid-ssr-handler`), and every dependency
 *   is bundled in: `server.js` is one self-contained, minified file (only
 *   `node:*` builtins stay external, served by `nodejs_compat`). workerd
 *   rejects a main module whose named exports are not handlers, and a split
 *   build exports shared bindings to its chunks. In the prerender build
 *   (`UI_KIT_BUILD=prerender`) both environments go to `dist/prerender/`.
 * - `serverStubs`: modules the Worker never runs are stubs in the ssr
 *   build: client-only lazy islands (`*-island.lazy.tsx`: the server
 *   renders their fallback), browser tasks (`*.task.lazy.ts`: WASM
 *   loaders and DOM code never reach the Worker) and, outside the
 *   prerender build, the
 *   `prerenderOnly` modules (prerendered pages are static assets). A stub
 *   throws if it is ever run.
 */

/** `UI_KIT_BUILD=prerender`: the build `ui-kit prerender` runs (never deployed). */
export const PRERENDER_BUILD_ENV = 'UI_KIT_BUILD'

export function isPrerenderBuild(): boolean {
    return process.env[PRERENDER_BUILD_ENV] === 'prerender'
}

export function workerServerBuild(workerEntry: string): Plugin {
    return {
        name: 'ui-kit:worker-server-build',
        apply: 'build',
        configEnvironment(name, config) {
            config.build ??= {}
            if (isPrerenderBuild()) {
                config.build.outDir =
                    name === 'ssr'
                        ? 'dist/prerender/server'
                        : 'dist/prerender/client'
            }
            if (name !== 'ssr') return
            config.build.rollupOptions ??= {}
            config.build.rollupOptions.input = { index: workerEntry }
            // One chunk (Rolldown's `codeSplitting: false`, which replaced
            // `inlineDynamicImports`).
            config.build.rollupOptions.output = {
                ...config.build.rollupOptions.output,
                codeSplitting: false,
            }
            // Smaller upload and faster cold start (parse time counts as CPU).
            config.build.minify = true
            config.resolve ??= {}
            config.resolve.noExternal = true
        },
    }
}

const SERVER_STUB = '\0ui-kit:server-stub:'

/** A lazy island: client-only, never in the server bundle. */
export const LAZY_ISLAND = /-island\.lazy\.tsx$/

/** A browser task (`src/browser-tasks/*.task.lazy.ts`): browser only, never in the server bundle. */
export const BROWSER_TASK = /\.task\.lazy(?:\.ts)?$/

export function serverStubs(prerenderOnly: RegExp | undefined): Plugin {
    const stubs: readonly { readonly test: RegExp; readonly code: string }[] = [
        {
            test: LAZY_ISLAND,
            code: 'export default function ClientOnlyIsland() { throw new Error("client-only island loaded on the server"); }',
        },
        {
            test: BROWSER_TASK,
            code: 'export default { _tag: "BrowserTask", run() { throw new Error("browser task loaded on the server"); } };',
        },
        ...(prerenderOnly === undefined || isPrerenderBuild()
            ? []
            : [
                  {
                      test: prerenderOnly,
                      code: 'export default function PrerenderedPage() { throw new Error("a prerendered page: the Worker never renders it"); }',
                  },
              ]),
    ]
    return {
        name: 'ui-kit:server-stubs',
        apply: 'build',
        enforce: 'pre',
        applyToEnvironment: (environment) => environment.name === 'ssr',
        resolveId(source) {
            const index = stubs.findIndex((stub) => stub.test.test(source))
            return index === -1 ? null : `${SERVER_STUB}${index}`
        },
        load(id) {
            if (!id.startsWith(SERVER_STUB)) return null
            return stubs[Number(id.slice(SERVER_STUB.length))]?.code ?? null
        },
    }
}
