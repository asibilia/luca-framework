import { dirname } from 'node:path'

import { GlobalWindow } from 'happy-dom'

import { registerSolidJsx } from './solid-jsx.ts'

/**
 * `@alecsibilia/ui-kit/test/dom-preload`: the Bun preload for a view probe
 * (`<name>.view.probe.tsx`). It compiles Solid JSX (`.jsx` and `.tsx`) to
 * Solid's browser output and installs a `happy-dom` window as the global
 * `window` and `document`, so `renderView` can mount a view and drive it.
 *
 * Run it under Solid's browser build, as `runViewProbe` does:
 *
 * ```sh
 * bun --conditions=browser --preload @alecsibilia/ui-kit/test/dom-preload notes-panel.view.probe.tsx
 * ```
 *
 * It needs `happy-dom` and `@solidjs/compiler` (optional peer dependencies
 * of the kit).
 */
const window = new GlobalWindow({ url: 'http://localhost/' })

/** Globals Bun already has that must be happy-dom's, so DOM events work. */
const REPLACE = new Set([
    'CustomEvent',
    'Event',
    'EventTarget',
    'document',
    'window',
])

const SKIP = new Set(['constructor', 'globalThis', 'global', 'undefined'])

const names = new Set<string>()
for (
    let proto: object | null = window;
    proto !== null && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto)
) {
    for (const name of Object.getOwnPropertyNames(proto)) names.add(name)
}

for (const name of names) {
    if (SKIP.has(name)) continue
    if (name in globalThis && !REPLACE.has(name)) continue
    let value: unknown
    try {
        value = Reflect.get(window, name)
    } catch {
        continue
    }
    Object.defineProperty(globalThis, name, {
        configurable: true,
        writable: true,
        value:
            typeof value === 'function' && /^[a-z]/.test(name)
                ? value.bind(window)
                : value,
    })
}

/** Solid's packages, as a compiled view imports them. */
const SOLID_IMPORT =
    /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(solid-js|@solidjs\/web)\2/g

/**
 * A compiled view imports Solid (`solid-js`, `@solidjs/web`). When the
 * view's own folder can't resolve it (a linked kit, an app without Solid in
 * its own `node_modules`), it takes the kit's, which `renderView` uses too.
 */
const solidFromKit = (code: string, path: string): string =>
    code.replace(SOLID_IMPORT, (whole, before, quote, name) => {
        try {
            Bun.resolveSync(name, dirname(path))
            return whole
        } catch {
            const own = Bun.resolveSync(name, import.meta.dir)
            return `${before}${quote}${own}${quote}`
        }
    })

registerSolidJsx({ generate: 'dom', rewrite: solidFromKit })
