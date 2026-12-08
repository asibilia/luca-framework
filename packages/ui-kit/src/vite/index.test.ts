import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'bun:test'

import {
    bindingSpecsOf,
    defineResources,
    type ResourcesDecl,
} from '../logic/resources.ts'
import { uiKit } from './index.ts'

/* The Vite plugin's dev config module: the bindings `vite dev` waits for. */

const made: string[] = []
afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

type Hook = (...args: unknown[]) => unknown

/** Calls one hook of the plugin's core (`ui-kit`) part. */
function hookOf(plugin: unknown, name: string): Hook {
    const hook: unknown =
        typeof plugin === 'object' && plugin !== null
            ? Reflect.get(plugin, name)
            : undefined
    if (typeof hook !== 'function') throw new Error(`no ${name} hook`)
    return (...args) => Reflect.apply(hook, plugin, args)
}

/** The dev config module `vite dev` loads, for a declaration. */
function devConfigOf(resources: ResourcesDecl) {
    const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-vite-'))
    made.push(appDir)
    const cwd = process.cwd()
    // The plugin writes its `.ui-kit/` stubs into the working folder.
    process.chdir(appDir)
    try {
        const plugins = uiKit({ resources })
        const core = plugins.find((plugin) => plugin.name === 'ui-kit')
        hookOf(core, 'config')({ root: appDir }, { command: 'serve' })
        const virtualId = 'virtual:ui-kit/dev-config'
        const id = String(hookOf(core, 'resolveId')(virtualId))
        const source = String(hookOf(core, 'load')(id))
        const json = source.replace(/^export default /, '')
        return JSON.parse(json) as { readonly names: readonly string[] }
    } finally {
        process.chdir(cwd)
    }
}

describe('the ui-kit Vite plugin', () => {
    it('dev binding names leave out send email bindings', () => {
        const resources = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            d1: { DB: {} },
            email: { EMAIL: { from: 'hello@example.com' } },
        })
        // The sender is a declared binding, yet `vite dev` never waits for it.
        expect(Object.keys(bindingSpecsOf(resources))).toEqual(['DB', 'EMAIL'])
        expect(devConfigOf(resources).names).toEqual(['DB'])
    })
})
