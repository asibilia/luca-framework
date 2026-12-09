/**
 * The last checks of `client-nav.e2e.ts`: an injected inline script and
 * live cursors after a client navigation, and links with JavaScript off.
 */
import type { Browser } from 'playwright'

import {
    BASE,
    PLAN,
    check,
    clearCspViolations,
    clickAndWaitNav,
    readCspViolations,
    trackCspViolations,
    waitInteractive,
} from './client-nav-setup.ts'

/** A stored-XSS stand-in, then live cursors, after a client navigation. */
export async function checkInjectedScriptAndCursors(
    browser: Browser
): Promise<void> {
    // ------------------------------------------- injected script + cursors
    // A stored-XSS stand-in: the plan page's HTML gains an inline script its
    // own CSP doesn't allow. A direct load blocks it (parser + CSP); the
    // client navigation must not run it either. (On `vite dev` there is no
    // CSP at all, so a direct load would run it too: checked on workerd only.)
    const hasCsp = (await fetch(BASE + '/')).headers.has(
        'content-security-policy'
    )
    if (hasCsp) {
        const planCsp = (await fetch(BASE + PLAN)).headers.get(
            'content-security-policy'
        )
        check(
            planCsp !== null && !planCsp.includes('unsafe-inline'),
            'plan page CSP has no unsafe-inline',
            planCsp
        )
    }
    {
        const ctx = await browser.newContext({ reducedMotion: 'reduce' })
        const a = await ctx.newPage()
        await trackCspViolations(a)
        const logs: string[] = []
        a.on('console', (m) => logs.push(m.text()))
        await a.route('**/plans/voltar-main', async (route) => {
            try {
                const res = await route.fetch()
                const body = (await res.text()).replace(
                    '<main',
                    '<script>window.__pwned=1</script><main'
                )
                await route.fulfill({ response: res, body })
            } catch {
                // The page moved on (unroute / close) while this request was in flight.
            }
        })
        await a.goto(BASE + '/', { waitUntil: 'networkidle' })
        await waitInteractive(a)
        await clickAndWaitNav(a, '[data-testid="nav-plan"]')
        const pwned = await a.evaluate(
            () => (window as unknown as { __pwned?: number }).__pwned ?? null
        )
        if (hasCsp) {
            check(
                pwned === null,
                'injected inline script not run by client navigation',
                pwned
            )
            check(
                logs.some((l) => l.includes('[nav] skipped an inline script')),
                'skipped script logged'
            )
        } else {
            console.log(
                '     (no CSP on this server: injected-script check skipped)'
            )
        }
        // Live cursors after a client navigation: a second viewer moves, this one sees it.
        await a.unrouteAll({ behavior: 'ignoreErrors' })
        await clearCspViolations(a)
        const b = await ctx.newPage()
        await trackCspViolations(b)
        await b.goto(BASE + PLAN, { waitUntil: 'networkidle' })
        await waitInteractive(b)
        await a.waitForTimeout(800)
        for (let i = 0; i < 8; i += 1) {
            await b.mouse.move(200 + i * 20, 300 + i * 10)
            await b.waitForTimeout(60)
        }
        const cursorRendered = await a
            .waitForFunction(
                () =>
                    document.querySelector(
                        'svg.ui-live-cursors g.ui-live-cursor[data-cursor-peer]'
                    ) !== null,
                null,
                { timeout: 5000 }
            )
            .then(
                () => true,
                () => false
            )
        check(
            cursorRendered,
            'live cursors render as SVG <g> after a client navigation'
        )
        const readCursor = () =>
            a.evaluate(() => {
                const svg = document.querySelector('svg.ui-live-cursors')
                const g = svg?.querySelector(
                    'g.ui-live-cursor[data-cursor-peer]'
                )
                if (!svg || !g) return null
                const rect = g.getBoundingClientRect()
                const styled =
                    (svg.hasAttribute('style') ? 1 : 0) +
                    svg.querySelectorAll('[style]').length
                return {
                    transform: g.getAttribute('transform') ?? '',
                    x: Math.round(rect.x),
                    y: Math.round(rect.y),
                    styled,
                }
            })
        const first = await readCursor()
        for (let i = 0; i < 8; i += 1) {
            await b.mouse.move(560 + i * 20, 480 + i * 12)
            await b.waitForTimeout(60)
        }
        const moved =
            first !== null &&
            (await a
                .waitForFunction(
                    (prev) => {
                        const g = document.querySelector(
                            'svg.ui-live-cursors g.ui-live-cursor[data-cursor-peer]'
                        )
                        return (
                            g !== null && g.getAttribute('transform') !== prev
                        )
                    },
                    first.transform,
                    { timeout: 5000 }
                )
                .then(
                    () => true,
                    () => false
                ))
        const second = await readCursor()
        check(
            moved &&
                first !== null &&
                second !== null &&
                second.transform !== first.transform &&
                (second.x !== first.x || second.y !== first.y),
            'live cursor transform and bounding rect update on move',
            { first, second }
        )
        check(
            first !== null &&
                second !== null &&
                first.styled === 0 &&
                second.styled === 0,
            'zero style attributes on live cursors SVG overlay',
            { first: first?.styled, second: second?.styled }
        )
        const violationsA = await readCspViolations(a)
        const violationsB = await readCspViolations(b)
        check(
            violationsA.length === 0 && violationsB.length === 0,
            'zero CSP violations on live cursors pages',
            { a: violationsA, b: violationsB }
        )
        const notes = await a.getAttribute(
            '[data-testid="plan-notes-card"]',
            'data-testid'
        )
        check(notes !== null, 'notes island present after a client navigation')
        await ctx.close()
    }
}

/** With JavaScript off, a link is a full document load. */
export async function checkJsOff(browser: Browser): Promise<void> {
    // --------------------------------------------------------------- JS off
    const off = await browser.newContext({
        javaScriptEnabled: false,
        reducedMotion: 'reduce',
    })
    const offPage = await off.newPage()
    let offDocs = 0
    offPage.on('request', (r) => {
        if (r.resourceType() === 'document') offDocs += 1
    })
    await offPage.goto(BASE + '/')
    await Promise.all([
        offPage.waitForURL(`**${PLAN}`),
        offPage.click('[data-testid="nav-plan"]', { noWaitAfter: true }),
    ])
    check(offDocs === 2, 'JS off: a link is a full load', offDocs)
    await off.close()
}
