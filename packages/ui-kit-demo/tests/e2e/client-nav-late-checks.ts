/**
 * The last checks of `client-nav.e2e.ts`: an injected inline script and
 * live cursors after a client navigation, and links with JavaScript off.
 */
import type { Browser } from 'playwright'

import {
    BASE,
    PLAN,
    check,
    clickAndWaitNav,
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
    {
        const ctx = await browser.newContext({ reducedMotion: 'reduce' })
        const a = await ctx.newPage()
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
        const b = await ctx.newPage()
        await b.goto(BASE + PLAN, { waitUntil: 'networkidle' })
        await waitInteractive(b)
        await a.waitForTimeout(800)
        for (let i = 0; i < 8; i += 1) {
            await b.mouse.move(200 + i * 20, 300 + i * 10)
            await b.waitForTimeout(60)
        }
        const cursors = await a
            .waitForFunction(
                () =>
                    document.querySelectorAll('.ui-live-cursors > *').length >
                    0,
                null,
                { timeout: 5000 }
            )
            .then(
                () => true,
                () => false
            )
        check(cursors, 'live cursors work after a client navigation')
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
