import { ISLAND_ATTR } from '../logic/island-def.ts'

/**
 * The kit's only contact with Solid's private hydration globals, for the
 * client navigation runtime's second (third, ...) hydration pass in one
 * document (`packages/ui-kit/docs/ui-kit-page-transitions.md`, layer 2).
 *
 * Solid 2 hydrates server HTML once per document: `@solidjs/web`'s
 * `hydrate()` starts with `if (_$HY.done) return render(...)` (a client
 * render that throws the server DOM away), and `_$HY.done` turns true in a
 * `setTimeout` after the first pass drains (solidjs/solid#3845, closed as
 * intended: late hydration of DOM that has sat in the document is unsafe).
 * A client navigation hydrates *fresh* DOM: parsed from the next page's
 * response, inserted and claimed in the same task, with freshly serialized
 * data under fresh keys. For that one case the kit:
 *
 * 1. gives every island root of the fetched page its own id namespace
 *    (`namespaceIslandIds`): Solid keeps per-id state at module level
 *    (`_fragments`, `_$HY.r`), and a reused `i0_` hangs its boundaries
 *    (rendered, never bound, no error);
 * 2. re-opens hydration (`reopenHydration`): `done`, `completed`, `events`;
 * 3. forgets the serialized data of roots that are gone (`forgetHydrationData`),
 *    or `_$HY.r` grows by every page's unclaimed entries.
 *
 * Pinned to Solid 2.0.4 / @solidjs/web 2.0.4 (`SOLID_HYDRATION_PIN`):
 * `tests/hydration-reset.test.ts` reads the installed Solid sources and
 * fails loudly when any line this relies on moves, and the browser check
 * (`tests/e2e/client-nav.e2e.ts`) asserts 0 replaced nodes and bound
 * handlers after a client navigation. If it breaks, the runtime falls back
 * to full page loads (`hydrationReopenable()` is false).
 */

/** The Solid versions the reset is written against (exact pins in every package.json). */
export const SOLID_HYDRATION_PIN = {
    'solid-js': '2.0.4',
    '@solidjs/web': '2.0.4',
} as const

/** The slice of Solid's `_$HY` global the kit touches. */
interface HydrationGlobal {
    done?: boolean
    completed?: WeakSet<Node> | null
    events?: unknown[] | null
    r?: Record<string, unknown>
}

function hydrationGlobal(): HydrationGlobal | undefined {
    return (globalThis as { _$HY?: HydrationGlobal })._$HY
}

/**
 * Whether this document's Solid looks like the one the reset was written
 * for (the bootstrap ran and `_$HY` has the expected shape). The client
 * navigation runtime checks it before every swap and does a full load when
 * it is false.
 */
export function hydrationReopenable(): boolean {
    const hy = hydrationGlobal()
    return (
        hy !== undefined &&
        typeof hy.r === 'object' &&
        hy.r !== null &&
        (hy.done === undefined || typeof hy.done === 'boolean')
    )
}

/**
 * Re-opens Solid's hydration for one fresh pass. Call it after the fetched
 * page's body is in the document and its serialization scripts have run,
 * and before hydrating its island roots, all in the same task.
 *
 * @throws When `_$HY` is missing (the page never loaded Solid's bootstrap).
 */
export function reopenHydration(): void {
    const hy = hydrationGlobal()
    if (!hy)
        throw new Error(
            "[nav] no _$HY: this page never ran Solid's hydration bootstrap"
        )
    hy.done = false
    hy.completed = new WeakSet()
    // No event capture: the swap and the pass run in one task, so no user
    // event can land on the new DOM before it is claimed.
    hy.events = null
}

/**
 * Prefixes every `_$HY.r["<id>…` key in a script body for the island root
 * ids `ids` (`i0_` → `n3i0_`). Pure; exported for tests.
 *
 * @example
 * ```ts
 * namespaceScriptKeys('_$HY.r["i0_0"]=1;_$HY.r["i10_"]=2', ["i0_"], "n3");
 * // '_$HY.r["n3i0_0"]=1;_$HY.r["i10_"]=2'
 * namespaceScriptKeys('_$HY.r["_assets"]=($R[9]={i0_001:"/a.js",i10_001:"/b.js"})', ["i0_"], "n3");
 * // '_$HY.r["_assets"]=($R[9]={n3i0_001:"/a.js",i10_001:"/b.js"})'
 * ```
 */
export function namespaceScriptKeys(
    text: string,
    ids: readonly string[],
    prefix: string
): string {
    if (ids.length === 0) return text
    const alternatives = ids
        .map((id) => id.replace(/[^a-zA-Z0-9_]/g, ''))
        .join('|')
    const keyed = text.replace(
        new RegExp(`_\\$HY\\.r\\["(${alternatives})`, 'g'),
        `_$HY.r["${prefix}$1`
    )
    // The module maps (`_$HY.r["_assets"]`, `_$HY.r["<boundary id>_assets"]`
    // = `{i0_00116: "/assets/x.js", ...}`):
    // Solid looks a nested `lazy()` up by its hydration id in `_$HY.modules`.
    const assetKey = new RegExp(
        `([{,])((?:${alternatives})[A-Za-z0-9_]*):`,
        'g'
    )
    return keyed.replace(
        /(_\$HY\.r\["[^"]*_assets"\]=(?:\$R\[\d+\]=)?\(?(?:\$R\[\d+\]=)?)(\{[^}]*\})/g,
        (_m, head: string, map: string) =>
            head + map.replace(assetKey, `$1${prefix}$2:`)
    )
}

const isExecutable = (script: HTMLScriptElement): boolean =>
    !script.hasAttribute('src') &&
    (script.type === '' ||
        script.type === 'text/javascript' ||
        script.type === 'module')

/**
 * Gives the fetched page's hydrated island roots a fresh id namespace:
 * the root's `data-kit-island-id`, every `_hk` under it that starts with
 * that id, and the `_$HY.r` keys in the page's inline scripts.
 *
 * @param doc - the fetched page, parsed (`DOMParser`), not yet in the document
 * @param prefix - unique per navigation in this document (`n3`)
 * @returns The new root ids (`n3i0_`, ...), for `forgetHydrationData` later.
 */
export function namespaceIslandIds(doc: Document, prefix: string): string[] {
    const ids: string[] = []
    for (const root of doc.querySelectorAll<HTMLElement>(
        `[${ISLAND_ATTR.id}]`
    )) {
        const id = root.getAttribute(ISLAND_ATTR.id) ?? ''
        if (id === '') continue
        ids.push(id)
        root.setAttribute(ISLAND_ATTR.id, prefix + id)
        for (const node of root.querySelectorAll('[_hk]')) {
            const hk = node.getAttribute('_hk') ?? ''
            if (hk.startsWith(id)) node.setAttribute('_hk', prefix + hk)
        }
    }
    if (ids.length > 0) {
        for (const script of doc.querySelectorAll<HTMLScriptElement>(
            'script'
        )) {
            if (isExecutable(script) && script.textContent) {
                script.textContent = namespaceScriptKeys(
                    script.textContent,
                    ids,
                    prefix
                )
            }
        }
    }
    return ids.map((id) => prefix + id)
}

/**
 * Deletes the serialized hydration data (`_$HY.r`) of island roots that
 * are gone (disposed by a client navigation, or replaced by a persisted
 * island). Root ids end in `_`, so prefixes never overlap (`i1_` vs `i10_`).
 *
 * @returns How many entries were deleted.
 */
export function forgetHydrationData(rootIds: readonly string[]): number {
    const r = hydrationGlobal()?.r
    if (!r || rootIds.length === 0) return 0
    let deleted = 0
    for (const key of Object.keys(r)) {
        if (rootIds.some((id) => key.startsWith(id))) {
            delete r[key]
            deleted += 1
        }
    }
    return deleted
}

/** Number of `_$HY.r` entries (leak checks in the browser tests). */
export function hydrationDataSize(): number {
    const r = hydrationGlobal()?.r
    return r ? Object.keys(r).length : 0
}
