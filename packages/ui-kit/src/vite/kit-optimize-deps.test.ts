import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import solidPlugin from '@solidjs/vite-plugin'
import { afterAll, describe, expect, it } from 'bun:test'
import { createServer, type Plugin } from 'vite'

import { defineResources } from '../logic/resources.ts'
import { uiKit } from './index.ts'

/**
 * `vite dev` on an app that installed the published kit (#946). The kit
 * ships its Solid views as `.jsx` (`dist/view/index.js` imports
 * `./boundary.jsx`). Vite's dep optimiser pre-bundles node_modules with the
 * Solid plugin's optimiser JSX setting, React's classic transform, so a
 * pre-bundled kit calls `React.createElement` and every island crashes in
 * the browser. The kit's Vite plugin keeps the kit out of the optimiser.
 *
 * The fixture app is a throwaway folder: an installed kit of the published
 * shape (package.json `exports` to `dist/`, a `.jsx` view), `solid-js` and
 * `@solidjs/web` linked from this repo, and a client entry importing the
 * kit's `/view`. It starts a real dev server (with the Solid plugin and the
 * kit plugin's core) and asks the browser environment for the entry and the
 * kit module it imports.
 */

const KIT_DIR = join(import.meta.dir, '..', '..')
const made: string[] = []
afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

function write(path: string, text: string): void {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
}

/** An app folder with a kit installed in the published shape. */
function fixtureApp(): string {
    const app = mkdtempSync(join(tmpdir(), 'ui-kit-optimize-deps-'))
    made.push(app)
    write(
        join(app, 'package.json'),
        JSON.stringify({
            name: 'fixture-app',
            private: true,
            type: 'module',
            dependencies: {
                '@alecsibilia/ui-kit': '*',
                '@solidjs/web': '*',
                'solid-js': '*',
            },
        })
    )
    for (const name of ['solid-js', '@solidjs/web']) {
        const link = join(app, 'node_modules', name)
        mkdirSync(dirname(link), { recursive: true })
        symlinkSync(join(KIT_DIR, 'node_modules', name), link, 'dir')
    }
    const kit = join(app, 'node_modules/@alecsibilia/ui-kit')
    write(
        join(kit, 'package.json'),
        JSON.stringify({
            name: '@alecsibilia/ui-kit',
            version: '0.0.0',
            type: 'module',
            exports: { './view': './dist/view/index.js' },
            peerDependencies: { '@solidjs/web': '*', 'solid-js': '*' },
        })
    )
    write(
        join(kit, 'dist/view/index.js'),
        "export { Boundary } from './boundary.jsx'\n"
    )
    write(
        join(kit, 'dist/view/boundary.jsx'),
        'export function Boundary(props) {\n    return <div class="boundary">{props.children}</div>\n}\n'
    )
    write(
        join(app, 'index.html'),
        '<!doctype html><html><body><script type="module" src="/src/main.js"></script></body></html>\n'
    )
    write(
        join(app, 'src/main.js'),
        "import { Boundary } from '@alecsibilia/ui-kit/view'\n\nconsole.log(Boundary)\n"
    )
    return app
}

/** The kit plugin's core part (`ui-kit`), made in the app's folder (it writes `.ui-kit/` there). */
function kitCore(app: string): Plugin {
    const cwd = process.cwd()
    process.chdir(app)
    try {
        const plugins = uiKit({
            resources: defineResources({
                name: 'fixture-app',
                compatibility: { date: '2026-11-01', flags: [] },
            }),
        })
        const core = plugins.find((plugin) => plugin.name === 'ui-kit')
        if (core === undefined) throw new Error('no ui-kit plugin')
        return core
    } finally {
        process.chdir(cwd)
    }
}

describe('vite dev on an app with the published kit installed', () => {
    it("serves the kit's .jsx compiled by Solid, never pre-bundled with React's JSX", async () => {
        const app = fixtureApp()
        const server = await createServer({
            root: app,
            configFile: false,
            logLevel: 'silent',
            cacheDir: join(app, 'node_modules/.vite'),
            server: { middlewareMode: true, ws: false },
            plugins: [kitCore(app), ...solidPlugin()],
        })
        try {
            const client = server.environments.client
            expect(client.config.optimizeDeps.exclude).toContain(
                '@alecsibilia/ui-kit'
            )
            const entry = await client.transformRequest('/src/main.js')
            const kitUrl = /from\s+"([^"]*ui-kit[^"]*)"/.exec(
                entry?.code ?? ''
            )?.[1]
            expect(kitUrl).toBeDefined()
            // Not the optimiser's pre-bundle: the kit's own file.
            expect(kitUrl).not.toContain('.vite/deps')
            expect(kitUrl).toContain('/dist/view/index.js')
            const view = await client.transformRequest(
                kitUrl!.replace(/index\.js/, 'boundary.jsx')
            )
            const code = view?.code ?? ''
            expect(code).not.toContain('React.createElement')
            // Solid's compiled template, from the pre-bundled @solidjs/web the
            // app gets too (one copy of Solid).
            expect(code).toContain('_$template(`<div class=boundary>`)')
            expect(code).toContain('.vite/deps/@solidjs_web.js')
        } finally {
            await server.close()
        }
    }, 30_000)
})
