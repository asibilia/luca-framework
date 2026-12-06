import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { afterEach, describe, expect, it } from 'bun:test'

import {
    forgetHydrationData,
    hydrationDataSize,
    hydrationReopenable,
    namespaceScriptKeys,
    reopenHydration,
    SOLID_HYDRATION_PIN,
} from './hydration-reset.ts'

/**
 * LOUD PIN: client navigation (`client/nav-client.ts`) hydrates a
 * second page in one document by resetting Solid's private `_$HY` flags
 * (`hydration-reset.ts`, the one kit file that touches them). Solid closed
 * the issue asking for this as intended (solidjs/solid#3845), so nothing
 * stops a release from moving these lines. This test reads the installed
 * Solid and fails on any change the reset relies on.
 *
 * If it fails after a Solid upgrade: do NOT just update the strings. Re-run
 * the demo's client navigation e2e test (0 new-page island nodes replaced, handlers
 * bound like a direct load), re-read `hydrate()` in `@solidjs/web` and
 * `drainHydrationCallbacks` / `_fragments` in `solid-js`, then update
 * `hydration-reset.ts`, `SOLID_HYDRATION_PIN` and this file together. Until
 * then, the routes' client sections (`navigation: { client }`) can be removed: every link is a full load.
 */

/** The kit package folder: the installed Solid is resolved from here. */
const KIT = resolve(import.meta.dir, '../..')

/** The installed package folder of `pkg`, as the kit resolves it. */
function packageDir(pkg: string): string {
    return dirname(Bun.resolveSync(`${pkg}/package.json`, KIT))
}

function versionOf(pkg: string): unknown {
    const json: unknown = JSON.parse(
        readFileSync(join(packageDir(pkg), 'package.json'), 'utf8')
    )
    return typeof json === 'object' && json !== null && 'version' in json
        ? json.version
        : undefined
}

function dist(pkg: string, file: string): string {
    return readFileSync(join(packageDir(pkg), 'dist', file), 'utf8')
}

describe('Solid internals the client navigation reset relies on (pinned)', () => {
    it('exactly the pinned Solid versions are installed and declared', () => {
        expect(versionOf('@solidjs/web')).toBe(
            SOLID_HYDRATION_PIN['@solidjs/web']
        )
        expect(versionOf('solid-js')).toBe(SOLID_HYDRATION_PIN['solid-js'])
        const json = JSON.parse(
            readFileSync(join(KIT, 'package.json'), 'utf8')
        ) as {
            peerDependencies: Record<string, string>
            devDependencies: Record<string, string>
        }
        for (const deps of [json.peerDependencies, json.devDependencies]) {
            expect(deps['solid-js']).toBe(SOLID_HYDRATION_PIN['solid-js'])
            expect(deps['@solidjs/web']).toBe(
                SOLID_HYDRATION_PIN['@solidjs/web']
            )
        }
    })

    const web = dist('@solidjs/web', 'web.js')
    const core = dist('solid-js', 'solid.js')
    const server = dist('@solidjs/web', 'server.js')

    const pins: ReadonlyArray<readonly [string, string, string]> = [
        // The only gate: a done document client-renders (throws server DOM away).
        [
            'web',
            'if (hy.done) return render(code, element, [...element.childNodes], options);',
            'hydrate() gate',
        ],
        [
            'web',
            'sharedConfig.completed = globalThis._$HY.completed;',
            'completed set read per pass',
        ],
        [
            'web',
            'sharedConfig.events = globalThis._$HY.events;',
            'event replay buffer read per pass',
        ],
        [
            'web',
            'sharedConfig.load = id => globalThis._$HY.r[id];',
            'serialized data keyed by id in _$HY.r',
        ],
        [
            'web',
            'hyr[options.renderId + "_assets"] || hyr["_assets"]',
            'module maps keyed by render id',
        ],
        // `done` turns true in a timeout after the first pass drains.
        [
            'core',
            'if (globalThis._$HY) globalThis._$HY.done = true;',
            'done set after drain',
        ],
        // Re-entering hydration resets the core's own done state.
        [
            'core',
            'if (!was && v) {\n        _hydrationDone = false;',
            'hydrating=true re-opens the core',
        ],
        // Module-level per-id state: why every pass needs fresh ids.
        [
            'core',
            'const _fragments = new Map();',
            'module-level fragment state keyed by id',
        ],
        // Nested lazy() modules are looked up by hydration id (why `_assets` keys are namespaced).
        [
            'core',
            'globalThis._$HY?.modules?.[key]',
            'lazy modules keyed by hydration id',
        ],
        // The bootstrap ignores events while `events` is null (the swap's pass sets it so).
        [
            'server',
            'if(!e.events)return',
            'bootstrap skips capture without an events buffer',
        ],
        [
            'server',
            'r:new Proxy({},{set:(r,k,v)=>',
            '_$HY.r is a plain-target proxy (delete works)',
        ],
    ]
    for (const [where, text, what] of pins) {
        it(`${what}`, () => {
            const source =
                where === 'web' ? web : where === 'core' ? core : server
            if (!source.includes(text)) {
                throw new Error(
                    `Solid changed: "${what}" is gone from ${where}. The client navigation reset (packages/ui-kit/src/client/hydration-reset.ts) must be re-verified before this upgrade ships.`
                )
            }
        })
    }
})

describe('hydration-reset helpers', () => {
    const host = globalThis as { _$HY?: unknown }
    afterEach(() => {
        delete host._$HY
    })

    it('namespaces _$HY.r keys and module-map keys of the given roots only', () => {
        const script =
            '_$HY.r["i0_0"]=1;_$HY.r["i10_"]=2;_$HY.r["i6_001100_assets"]=($R[23]={i6_0011:"/x.js"});' +
            '_$HY.r["_assets"]=($R[25]={i0_001:"/a.js",i10_001:"/b.js"});x={i0_001:1}'
        expect(namespaceScriptKeys(script, ['i0_', 'i6_'], 'n3')).toBe(
            '_$HY.r["n3i0_0"]=1;_$HY.r["i10_"]=2;_$HY.r["n3i6_001100_assets"]=($R[23]={n3i6_0011:"/x.js"});' +
                '_$HY.r["_assets"]=($R[25]={n3i0_001:"/a.js",i10_001:"/b.js"});x={i0_001:1}'
        )
        expect(namespaceScriptKeys(script, [], 'n3')).toBe(script)
    })

    it('re-opens hydration: done, completed, events', () => {
        expect(hydrationReopenable()).toBe(false)
        expect(() => reopenHydration()).toThrow()
        const old = new WeakSet<object>()
        host._$HY = { done: true, completed: old, events: [], r: {} }
        expect(hydrationReopenable()).toBe(true)
        reopenHydration()
        const hy = host._$HY as {
            done: boolean
            completed: WeakSet<object>
            events: unknown
        }
        expect(hy.done).toBe(false)
        expect(hy.completed).not.toBe(old)
        expect(hy.events).toBeNull()
    })

    it('forgets the serialized data of gone roots (prefixes never overlap)', () => {
        host._$HY = {
            r: { i1_0: 1, i1_00_fr: 2, i10_0: 3, n2i1_0: 4, _assets: 5 },
        }
        expect(forgetHydrationData(['i1_', 'n2i1_'])).toBe(3)
        expect(Object.keys((host._$HY as { r: object }).r)).toEqual([
            'i10_0',
            '_assets',
        ])
        expect(hydrationDataSize()).toBe(2)
    })
})
