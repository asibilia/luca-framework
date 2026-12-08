import { dirname } from 'node:path'

import { GlobalWindow, type HTMLTemplateElement } from 'happy-dom'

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

/**
 * The table context a table part needs to be parsed. happy-dom drops a
 * `<tr>`, `<td>` or `<th>` at the root of a `<template>`, where browsers
 * keep it, and Solid builds every keyed table row (`DataTable`) from such a
 * template.
 */
const TABLE_CONTEXT: Readonly<Record<string, readonly string[]>> = {
    caption: ['table'],
    colgroup: ['table'],
    thead: ['table'],
    tbody: ['table'],
    tfoot: ['table'],
    col: ['table', 'colgroup'],
    tr: ['table', 'tbody'],
    td: ['table', 'tbody', 'tr'],
    th: ['table', 'tbody', 'tr'],
}

const templateProto = window.HTMLTemplateElement.prototype
const templateHtml = Object.getOwnPropertyDescriptor(templateProto, 'innerHTML')
const setTemplateHtml = templateHtml?.set
if (templateHtml !== undefined && setTemplateHtml !== undefined) {
    Object.defineProperty(templateProto, 'innerHTML', {
        ...templateHtml,
        set(this: HTMLTemplateElement, html: string) {
            const tag = /^\s*<([a-z]+)/i.exec(html)?.[1]?.toLowerCase()
            const context = tag === undefined ? undefined : TABLE_CONTEXT[tag]
            if (context === undefined) {
                setTemplateHtml.call(this, html)
                return
            }
            const open = context.map((t) => `<${t}>`).join('')
            const close = context.toReversed().map((t) => `</${t}>`)
            setTemplateHtml.call(this, `${open}${html}${close.join('')}`)
            let inner = this.content.firstChild
            for (let depth = 1; depth < context.length; depth += 1) {
                inner = inner?.firstChild ?? null
            }
            const nodes = inner === null ? [] : Array.from(inner.childNodes)
            while (this.content.firstChild !== null) {
                this.content.removeChild(this.content.firstChild)
            }
            for (const node of nodes) this.content.appendChild(node)
        },
    })
}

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
