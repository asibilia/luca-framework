import {
    type ViewTransitionLike,
    createAnnouncer,
    documentNonce,
    entryOf,
    focusAndAnnounce,
    loadStyles,
    preloadIslands,
    round,
    runScripts,
    scriptsAllowedBy,
    scrollAfterSwap,
    settled,
    swapHead,
    viewTransitionsWanted,
} from './head-swap.ts'
import type { AnyIslandTable, IslandsPass } from './hydration-pass.ts'
import { runIslandsPass } from './hydration-pass.ts'
import {
    forgetHydrationData,
    hydrationReopenable,
    namespaceIslandIds,
    reopenHydration,
} from './hydration-reset.ts'

import { ISLAND_ATTR } from '../logic/island-def.ts'
import {
    CLIENT_NAV_DATA_TYPE,
    navigationDecision,
    parseClientNavigationData,
    type ClientNavigationData,
} from '../logic/navigation-data.ts'
import { CLIENT_NAV_ACTIVE_ATTR } from '../logic/navigation-policy.ts'
import { normalizePathname } from '../logic/path.ts'
import { matchPattern } from '../logic/route-table.ts'
import type { KitScope } from '../runtime/query-scope.ts'
import type { SiteSettings } from '../view/app-scope.ts'
import { setClientNavigator } from '../view/router.ts'

export { scriptsAllowedBy } from './head-swap.ts'

/**
 * Client navigation (layer 2 of `packages/ui-kit/docs/ui-kit-page-transitions.md`): between
 * routes of the same named section (`navigation: { client: "app" }`), a
 * link click (or the `Navigate` Command) fetches the next page's server
 * HTML and swaps it in, instead of a new document. A link into another
 * section, or into a `document` route, is never intercepted: the browser
 * does a full load, which resets persisted islands, page models and room
 * sockets. Loaded by the island client entry only on pages whose head has
 * the client navigation data block (`<PageNavigation>`), as its own chunk.
 * The data block lists only this section's routes.
 *
 * One navigation:
 * 1. fetch the page (`X-Kit-Nav: 1`; an in-flight navigation is aborted
 *    by a newer one); full load instead on a network error, a non-OK
 *    status, a non-HTML or cross-origin answer, a redirect out of the
 *    section, a page without client navigation or of another section, a
 *    new client build, or a response whose CSP has no nonce;
 * 2. pick the inline scripts the **fetched response's own CSP** allows
 *    (its nonce or a listed `sha256`): anything else is what the parser
 *    would have blocked on a direct load (an injected `<script>`), so it
 *    never runs here either;
 * 3. give its island roots a fresh hydration-id namespace, load its
 *    stylesheets and island modules (so the swap and the pass run in one task);
 * 4. swap (inside a same-document view transition unless reduced motion):
 *    move `persist` islands into the new body, dispose every other island
 *    root and every page model not declared `persist`, replace the managed
 *    head tags and the body, push the URL, re-run the allowed scripts with
 *    this document's nonce, re-open Solid's hydration (`reopenHydration`, the
 *    kit's one contact with Solid's private flag) and hydrate the new
 *    islands in one pass;
 * 5. room sockets are held across the swap: a room the next page uses
 *    again is never reconnected; the others close once its islands started;
 * 6. scroll (top, `#hash`, or the saved position on Back / Forward), focus
 *    the new page's heading and announce its title to screen readers.
 * Any error after the swap began: a full load of the target.
 */

const matches = (pattern: string, path: string): boolean =>
    matchPattern({ pattern, pathname: path }) !== undefined

/** Kit-wide opt-out on a link: always a full load. */
const RELOAD_ATTR = 'data-kit-reload'

/** How long a hover prefetch is kept for the click that follows it. */
const PREFETCH_TTL_MS = 10_000
/** Hover time before a prefetch (Chrome's `moderate` speculation uses 200 ms). */
const PREFETCH_HOVER_MS = 80
/** How long rooms the old page used stay parked after the new page's islands started. */
const ROOM_HANDOFF_MS = 500
/** How long a navigation waits for the previous page's pass before swapping anyway. */
const PREVIOUS_PASS_WAIT_MS = 2_000

/** One navigation's timings (detail of the `kit:page-load` event on `window`). */
export interface NavTiming {
    readonly url: string
    readonly mode: NavMode
    /** Click to response parsed and checked. */
    readonly fetchMs: number
    /** Styles + island modules loaded, head + body swapped, scripts re-run. */
    readonly swapMs: number
    /** The new islands' hydration pass, until page models started. */
    readonly hydrateMs: number
    /** Click to interactive. */
    readonly totalMs: number
    readonly persisted: number
    readonly islands: number
    /** `_$HY.r` entries deleted for roots that are gone. */
    readonly forgotten: number
}

type NavMode = 'push' | 'replace' | 'traverse'

interface HistoryState {
    readonly kitNav: true
    readonly scroll: number
}

const isHistoryState = (value: unknown): value is HistoryState =>
    typeof value === 'object' &&
    value !== null &&
    (value as { kitNav?: unknown }).kitNav === true

export interface ClientNavigationStart {
    readonly table: AnyIslandTable
    readonly site: SiteSettings | null
    readonly scope: KitScope
    readonly first: IslandsPass
    readonly data: ClientNavigationData
}

/**
 * Installs client navigation on this document (kit-internal; called by
 * `startIslands` on pages in a client-navigation section).
 */
export function installClientNavigation(start: ClientNavigationStart): void {
    const { table, site, scope } = start
    /** This document's section; it never changes (crossing sections is a new document). */
    const here = start.data
    const entry = entryOf(document)
    const nonce = documentNonce()
    /** Every pass with live island roots (each pass's `roots` fills in as its roots hydrate). */
    let passes: IslandsPass[] = [start.first]
    let lastPass: IslandsPass = start.first
    const liveCount = (): number => passes.reduce((n, p) => n + p.roots.size, 0)
    let seq = 0
    let inFlight: AbortController | undefined
    /** The in-flight navigation's history mode (until it commits). */
    let inFlightMode: NavMode | undefined
    let prefetched:
        | {
              readonly href: string
              readonly at: number
              readonly res: Promise<Response>
          }
        | undefined
    const announcer = createAnnouncer()

    // The head's speculation rules stop prefetching this section's routes: this runtime fetches them.
    document.documentElement.setAttribute(CLIENT_NAV_ACTIVE_ATTR, here.section)
    history.scrollRestoration = 'manual'
    if (!isHistoryState(history.state))
        history.replaceState(
            { kitNav: true, scroll: scrollY } satisfies HistoryState,
            ''
        )

    const inSection = (url: URL): boolean => {
        if (url.origin !== location.origin) return false
        const path = normalizePathname(url.pathname)
        return here.client.some(
            (pattern) => matchPattern({ pattern, pathname: path }) !== undefined
        )
    }

    const followable = (a: HTMLAnchorElement | null): URL | undefined => {
        if (
            !a ||
            !a.href ||
            a.hasAttribute('download') ||
            a.hasAttribute(RELOAD_ATTR)
        )
            return undefined
        if (a.target !== '' && a.target !== '_self') return undefined
        if ((a.getAttribute('rel') ?? '').split(/\s+/).includes('external'))
            return undefined
        const url = new URL(a.href, location.href)
        return inSection(url) ? url : undefined
    }

    const fetchPage = (
        href: string,
        signal: AbortSignal
    ): Promise<Response> => {
        const hit = prefetched
        prefetched = undefined
        if (
            hit &&
            hit.href === href &&
            performance.now() - hit.at < PREFETCH_TTL_MS
        )
            return hit.res
        return fetch(href, {
            headers: { Accept: 'text/html', 'X-Kit-Nav': '1' },
            credentials: 'same-origin',
            signal,
        })
    }

    const fullLoad = (href: string, why: string): void => {
        console.info(`[nav] full page load (${why}): ${href}`)
        if (inFlight) inFlight.abort()
        location.assign(href)
    }

    async function go(
        href: string,
        mode: NavMode,
        restoreScroll?: number
    ): Promise<void> {
        const mine = ++seq
        // A replace that supersedes a push still in flight keeps the push:
        // that push never committed, so its history entry is still owed (a
        // route guard's redirect racing a sign-in's Navigate must not eat
        // the page the visitor came from).
        if (mode === 'replace' && inFlight && inFlightMode === 'push')
            mode = 'push'
        inFlight?.abort()
        const controller = new AbortController()
        inFlight = controller
        inFlightMode = mode
        const t0 = performance.now()
        const target = new URL(href, location.href)
        if (!hydrationReopenable())
            return fullLoad(
                target.href,
                "Solid's hydration globals look different"
            )

        let res: Response
        try {
            res = await fetchPage(target.href, controller.signal)
        } catch {
            if (controller.signal.aborted) return
            return fullLoad(target.href, 'network error')
        }
        if (mine !== seq) return
        const finalUrl = new URL(res.url || target.href, location.href)
        finalUrl.hash = target.hash
        if (!res.ok) return fullLoad(finalUrl.href, `status ${res.status}`)
        if (!(res.headers.get('content-type') ?? '').includes('text/html'))
            return fullLoad(finalUrl.href, 'not HTML')
        if (!inSection(finalUrl))
            return fullLoad(finalUrl.href, 'outside the section')
        let html: string
        try {
            html = await res.text()
        } catch {
            if (controller.signal.aborted) return
            return fullLoad(finalUrl.href, 'network error')
        }
        if (mine !== seq) return
        const next = new DOMParser().parseFromString(html, 'text/html')
        const nextData = parseClientNavigationData(
            next.querySelector(`script[type="${CLIENT_NAV_DATA_TYPE}"]`)
                ?.textContent
        )
        const decision = navigationDecision({
            here,
            finalPath: normalizePathname(finalUrl.pathname),
            next: nextData,
            matches,
        })
        if (!decision.swap || !nextData)
            return fullLoad(
                finalUrl.href,
                decision.swap ? 'no data' : decision.reason
            )
        const nextEntry = entryOf(next)
        if (nextEntry !== null && entry !== null && nextEntry !== entry)
            return fullLoad(finalUrl.href, 'a new client build')
        const allowed = await scriptsAllowedBy(
            res.headers.get('content-security-policy'),
            next,
            nonce !== ''
        )
        if (!allowed)
            return fullLoad(finalUrl.href, "the page's CSP has no nonce")
        if (mine !== seq) return
        const tFetched = performance.now()

        // Fresh hydration ids for this page's roots (Solid keeps per-id state).
        namespaceIslandIds(next, `n${mine}`)
        // Everything the swap needs is loaded before it, so the swap and the
        // hydration pass run in one task.
        try {
            await Promise.all([loadStyles(next), preloadIslands(next, table)])
        } catch (error) {
            if (mine !== seq) return
            console.error("[nav] loading the page's assets failed:", error)
            return fullLoad(finalUrl.href, 'assets failed to load')
        }
        await settled(lastPass.ready, PREVIOUS_PASS_WAIT_MS)
        if (mine !== seq) return
        if (mode !== 'traverse') {
            history.replaceState(
                {
                    ...(history.state as object),
                    kitNav: true,
                    scroll: scrollY,
                } satisfies HistoryState,
                ''
            )
        }

        let tSwapped = 0
        let persisted = 0
        let forgotten = 0
        let pass: IslandsPass | undefined
        const releaseRooms = scope.holdRooms()
        const swap = (): void => {
            // 1. Persisted islands: the live element replaces the new server copy.
            const keep = new Set<Element>()
            const replacedIds: string[] = []
            for (const el of next.body.querySelectorAll<HTMLElement>(
                `[${ISLAND_ATTR.persist}]`
            )) {
                const key = el.getAttribute(ISLAND_ATTR.persist) ?? ''
                const current = document.body.querySelector(
                    `[${ISLAND_ATTR.persist}="${CSS.escape(key)}"]`
                )
                if (!current || keep.has(current)) continue
                const replacedId = el.getAttribute(ISLAND_ATTR.id)
                if (replacedId) replacedIds.push(replacedId)
                el.replaceWith(current)
                keep.add(current)
            }
            persisted = keep.size
            // 2. Every other island root of the old page goes, with its data.
            const goneIds: string[] = [...replacedIds]
            for (const old of passes) {
                for (const [el, dispose] of [...old.roots]) {
                    if ([...keep].some((k) => k === el || k.contains(el)))
                        continue
                    old.roots.delete(el)
                    const id = el.getAttribute(ISLAND_ATTR.id)
                    if (id) goneIds.push(id)
                    try {
                        dispose()
                    } catch (error) {
                        console.error(
                            '[nav] disposing an island failed:',
                            error
                        )
                    }
                }
            }
            passes = passes.filter((old) => old.roots.size > 0)
            // 3. Page models that aren't `persist` (or not of this section), old outcomes, a new page lifecycle.
            scope.nextPage(nextData.section)
            // 4. Head, body, URL.
            swapHead(next)
            const body = document.adoptNode(next.body)
            body.append(announcer)
            document.documentElement.replaceChild(body, document.body)
            if (mode === 'push')
                history.pushState(
                    { kitNav: true, scroll: 0 } satisfies HistoryState,
                    '',
                    finalUrl.href
                )
            else if (mode === 'replace')
                history.replaceState(
                    { kitNav: true, scroll: 0 } satisfies HistoryState,
                    '',
                    finalUrl.href
                )
            // The history entry is written: nothing is owed any more.
            if (inFlight === controller) inFlightMode = undefined
            // 5. The new page's serialization scripts, then one fresh pass.
            runScripts(next, allowed, nonce)
            forgotten = forgetHydrationData(goneIds)
            reopenHydration()
            tSwapped = performance.now()
            pass = runIslandsPass({
                table,
                site,
                scope,
                root: document.body,
                skip: keep,
            })
            lastPass = pass
            passes.push(pass)
            scrollAfterSwap(finalUrl, restoreScroll)
        }

        const run = async (): Promise<void> => {
            swap()
            await pass?.ready
        }
        try {
            const transition = viewTransitionsWanted()
                ? (
                      document as Document & {
                          startViewTransition: (
                              cb: () => Promise<void>
                          ) => ViewTransitionLike
                      }
                  ).startViewTransition(run)
                : undefined
            if (transition) {
                await transition.updateCallbackDone
                void transition.finished.catch(() => {})
            } else {
                await run()
            }
        } catch (error) {
            console.error('[nav] the page swap failed:', error)
            releaseRooms()
            location.assign(finalUrl.href)
            return
        }
        const tReady = performance.now()
        setTimeout(releaseRooms, ROOM_HANDOFF_MS)
        focusAndAnnounce(announcer)
        if (inFlight === controller) {
            inFlight = undefined
            inFlightMode = undefined
        }
        const timing: NavTiming = {
            url: finalUrl.pathname + finalUrl.search,
            mode,
            fetchMs: round(tFetched - t0),
            swapMs: round(tSwapped - tFetched),
            hydrateMs: round(tReady - tSwapped),
            totalMs: round(tReady - t0),
            persisted,
            islands: liveCount(),
            forgotten,
        }
        window.dispatchEvent(
            new CustomEvent<NavTiming>('kit:page-load', { detail: timing })
        )
    }

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0) return
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return
        const a = (event.target as Element | null)?.closest?.('a') ?? null
        const url = followable(a as HTMLAnchorElement | null)
        if (!url) return
        // An in-page anchor: the browser scrolls, no fetch.
        if (
            url.pathname === location.pathname &&
            url.search === location.search &&
            url.hash !== ''
        )
            return
        event.preventDefault()
        const same =
            url.pathname === location.pathname && url.search === location.search
        void go(url.href, same ? 'replace' : 'push')
    })

    let hoverTimer: ReturnType<typeof setTimeout> | undefined
    document.addEventListener('pointerover', (event) => {
        clearTimeout(hoverTimer)
        const a = (event.target as Element | null)?.closest?.('a') ?? null
        const url = followable(a as HTMLAnchorElement | null)
        if (!url || prefetched?.href === url.href) return
        hoverTimer = setTimeout(() => {
            prefetched = {
                href: url.href,
                at: performance.now(),
                res: fetch(url.href, {
                    headers: { Accept: 'text/html', 'X-Kit-Nav': '1' },
                    credentials: 'same-origin',
                }),
            }
            prefetched.res.catch(() => {})
        }, PREFETCH_HOVER_MS)
    })

    window.addEventListener('popstate', (event) => {
        if (!isHistoryState(event.state)) return
        void go(location.href, 'traverse', event.state.scroll)
    })

    // Back to this document from the back/forward cache: nothing in flight.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) inFlight?.abort()
    })

    setClientNavigator((href, replace) => {
        const url = new URL(href, location.href)
        if (!inSection(url)) return false
        void go(url.href, replace ? 'replace' : 'push')
        return true
    })
}
