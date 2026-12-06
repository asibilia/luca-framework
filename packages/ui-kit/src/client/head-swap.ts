import { ISLAND_ATTR, type IslandDef } from '../logic/island-def.ts'
import { CLIENT_NAV_DATA_TYPE } from '../logic/navigation-data.ts'
import type { AnyIslandTable } from './index.ts'

/**
 * The document side of a client navigation (`nav-client.ts`): which inline
 * scripts the fetched page's CSP allows, the managed head tags it replaces,
 * its stylesheets and island modules, scrolling, focus and the screen
 * reader announcement. DOM only; no Solid.
 */

/** Head tags that belong to a page (replaced on every swap). */
export const MANAGED_HEAD = [
    'title',
    'meta[name]:not([name="viewport"])',
    'meta[property]',
    'link[rel="canonical"]',
    'link[rel="alternate"]',
    'script[type="application/ld+json"]',
    'script[type="application/kit-agent+json"]',
    `script[type="${CLIENT_NAV_DATA_TYPE}"]`,
].join(', ')

export const isExecutable = (script: HTMLScriptElement): boolean =>
    !script.hasAttribute('src') &&
    (script.type === '' ||
        script.type === 'text/javascript' ||
        script.type === 'module')

/** The nonce this document's scripts run with (`""` on a page served without CSP, e.g. `vite dev`). */
export function documentNonce(): string {
    return (
        document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? ''
    )
}

/** The island client entry a document loads (a new deploy changes it). */
export function entryOf(doc: Document): string | null {
    for (const script of doc.querySelectorAll<HTMLScriptElement>(
        'script[type="module"][src]'
    )) {
        const src = script.getAttribute('src') ?? ''
        if (src.includes('entry-client')) return src
    }
    return null
}

export async function sha256Base64(text: string): Promise<string> {
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text)
    )
    let binary = ''
    for (const byte of new Uint8Array(digest))
        binary += String.fromCharCode(byte)
    return btoa(binary)
}

/**
 * The fetched page's inline scripts its response's CSP allows. `undefined`
 * when the navigation must be a full load instead (this document enforces a
 * nonce CSP but the response has none, or the response's script CSP has no
 * nonce: a hash-CSP page). A document and response both without CSP (`vite
 * dev`) allow every inline script, as a direct load would.
 */
export async function scriptsAllowedBy(
    csp: string | null,
    next: Document,
    documentHasNonce: boolean
): Promise<Set<HTMLScriptElement> | undefined> {
    const inline = [
        ...next.querySelectorAll<HTMLScriptElement>('script'),
    ].filter(isExecutable)
    if (csp === null) return documentHasNonce ? undefined : new Set(inline)
    const scriptSrc = /(?:^|;)\s*script-src([^;]*)/.exec(csp)?.[1] ?? ''
    const nonce = /'nonce-([^']+)'/.exec(scriptSrc)?.[1]
    if (nonce === undefined) return undefined
    const hashes = new Set(
        [...scriptSrc.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1])
    )
    const allowed = new Set<HTMLScriptElement>()
    for (const script of inline) {
        if (script.getAttribute('nonce') === nonce) {
            allowed.add(script)
            continue
        }
        if (
            hashes.size > 0 &&
            hashes.has(await sha256Base64(script.textContent ?? ''))
        ) {
            allowed.add(script)
            continue
        }
        console.error(
            "[nav] skipped an inline script the page's CSP does not allow"
        )
    }
    return allowed
}

/** What the island client entry hands over (kit-internal). */

export interface ViewTransitionLike {
    readonly updateCallbackDone: Promise<void>
    readonly finished: Promise<void>
}

export function viewTransitionsWanted(): boolean {
    return (
        typeof (document as { startViewTransition?: unknown })
            .startViewTransition === 'function' &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
    )
}

export const round = (ms: number): number => Math.round(ms * 10) / 10

/** Resolves when `p` settles or after `ms`, whichever is first. */
export function settled(p: Promise<unknown>, ms: number): Promise<void> {
    return new Promise((resolve) => {
        const timer = setTimeout(resolve, ms)
        p.then(
            () => {
                clearTimeout(timer)
                resolve()
            },
            () => {
                clearTimeout(timer)
                resolve()
            }
        )
    })
}

/** Adds the next page's stylesheets this document lacks and waits for them. */
export function loadStyles(next: Document): Promise<unknown> {
    const have = new Set(
        [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) =>
            l.getAttribute('href')
        )
    )
    const waits: Promise<unknown>[] = []
    for (const link of next.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"]'
    )) {
        if (have.has(link.getAttribute('href'))) continue
        const copy = document.importNode(link, true) as HTMLLinkElement
        waits.push(
            new Promise(
                (resolve) => ((copy.onload = resolve), (copy.onerror = resolve))
            )
        )
        document.head.append(copy)
    }
    return Promise.all(waits)
}

/** Loads the next page's hydrated island modules (the pass then renders without waiting on the network). */
export function preloadIslands(
    next: Document,
    table: AnyIslandTable
): Promise<unknown> {
    const names = new Set<string>()
    for (const el of next.querySelectorAll(`[${ISLAND_ATTR.name}]`)) {
        if (el.hasAttribute(ISLAND_ATTR.wake)) continue
        names.add(el.getAttribute(ISLAND_ATTR.name) ?? '')
    }
    return Promise.all(
        [...names].map((name) =>
            (table[name] as IslandDef<unknown> | undefined)?.load()
        )
    )
}

/** Replaces the page-owned head tags and adds the next page's modulepreloads. */
export function swapHead(next: Document): void {
    for (const el of document.head.querySelectorAll(MANAGED_HEAD)) el.remove()
    for (const el of next.head.querySelectorAll(MANAGED_HEAD))
        document.head.append(document.importNode(el, true))
    const have = new Set(
        [...document.head.querySelectorAll('link[href]')].map((l) =>
            l.getAttribute('href')
        )
    )
    for (const link of next.head.querySelectorAll(
        'link[rel="modulepreload"]'
    )) {
        if (!have.has(link.getAttribute('href')))
            document.head.append(document.importNode(link, true))
    }
}

/** Re-runs the next page's allowed inline scripts (Solid's bootstrap is a no-op the second time; serialization fills `_$HY.r`). */
export function runScripts(
    next: Document,
    allowed: ReadonlySet<HTMLScriptElement>,
    nonce: string
): void {
    for (const script of next.querySelectorAll<HTMLScriptElement>('script')) {
        if (!allowed.has(script)) continue
        const run = document.createElement('script')
        if (nonce !== '') run.nonce = nonce
        if (script.type !== '') run.type = script.type
        run.textContent = script.textContent
        document.head.append(run)
        run.remove()
    }
}

export function scrollAfterSwap(url: URL, restore: number | undefined): void {
    if (restore !== undefined) {
        window.scrollTo(0, restore)
        return
    }
    const id = url.hash ? decodeURIComponent(url.hash.slice(1)) : ''
    const anchor = id ? document.getElementById(id) : null
    if (anchor) anchor.scrollIntoView()
    else window.scrollTo(0, 0)
}

/** A polite live region that moves with every swap (a region created with its text is often not read). */
export function createAnnouncer(): HTMLElement {
    const el = document.createElement('div')
    el.className = 'kit-sr-only'
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    el.setAttribute('aria-atomic', 'true')
    el.setAttribute('data-kit-announcer', '')
    document.body.append(el)
    return el
}

/** Focus the new page's first heading (or `main`) without scrolling, and announce its title. */
export function focusAndAnnounce(announcer: HTMLElement): void {
    const target =
        document.querySelector<HTMLElement>('main h1') ??
        document.querySelector<HTMLElement>('main')
    if (target) {
        if (!target.hasAttribute('tabindex'))
            target.setAttribute('tabindex', '-1')
        target.focus({ preventScroll: true })
    }
    announcer.textContent = ''
    // A separate task, so assistive tech sees a change.
    setTimeout(() => {
        announcer.textContent = document.title
    }, 50)
}
