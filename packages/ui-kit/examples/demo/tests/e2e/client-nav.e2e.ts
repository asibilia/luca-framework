import {
    checkInjectedScriptAndCursors,
    checkJsOff,
} from './client-nav-late-checks.ts'
/**
 * Browser check for client navigation (`packages/ui-kit/docs/ui-kit-page-transitions.md`, layer 2).
 * Not part of `bun test` (not a `.test.ts` file: it needs a running server
 * and Playwright). Against `bun run dev` (port 5400) or, with
 * `TARGET=preview`, `bun run preview` (port 5401), from the repo root:
 *
 *   bun packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts
 *   TARGET=preview bun packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts
 *
 * `DEV_PORT` / `PREVIEW_PORT` change the ports; `BASE` (an origin) wins
 * over both.
 *
 * Playwright is not a dependency of the repo: it is imported from
 * `PLAYWRIGHT` (a path to `playwright/index.mjs`) or Bun's global install.
 *
 * It pins what the kit's private Solid reset (`hydration-reset.ts`) must
 * keep true on every Solid upgrade: after a client navigation the new
 * page's islands claim their server DOM (0 island nodes replaced) and bind
 * the same handlers as a direct load. Plus: persistence (the plan presence
 * socket is not reopened, the trace model survives), head/title, Back /
 * Forward with scroll, 20+ navigations without leaks or errors, named
 * sections (same document within "app" and within "account", a full load
 * across them that closes the persisted room socket), JS off stays full
 * loads. Exits 1 on any failed check.
 */
import {
    BASE,
    PLAN,
    boundByName,
    check,
    chromium,
    clickAndWaitNav,
    failures,
    islandState,
    readCspViolations,
    trackCspViolations,
    waitInteractive,
} from './client-nav-setup.ts'

const browser = await chromium.launch()
try {
    // ---------------------------------------------------------------- JS on
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await trackCspViolations(page)
    const errors: string[] = []
    page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning')
            errors.push(`${m.type()}: ${m.text().slice(0, 300)}`)
    })
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    let documents = 0
    page.on('request', (r) => {
        if (r.resourceType() === 'document') documents += 1
    })
    const sockets: string[] = []
    const closed: string[] = []
    page.on('websocket', (ws) => {
        sockets.push(new URL(ws.url()).pathname)
        ws.on('close', () => closed.push(new URL(ws.url()).pathname))
    })
    await page.addInitScript(() => {
        // Element removals inside the *new* page's island roots (client
        // navigation namespaces them `n<k>i<j>_`): a root that client-rendered
        // instead of claiming its server DOM would remove it all.
        const w = window as unknown as { __removed: string[]; __armed: boolean }
        w.__removed = []
        w.__armed = false
        new MutationObserver((records) => {
            if (!w.__armed) return
            for (const m of records) {
                const t =
                    m.target.nodeType === 1
                        ? (m.target as Element)
                        : m.target.parentElement
                const root = t?.closest('[data-kit-island-id]')
                if (
                    !root ||
                    !/^n\d/.test(root.getAttribute('data-kit-island-id') ?? '')
                )
                    continue
                for (const n of m.removedNodes) {
                    if (n.nodeType === 1)
                        w.__removed.push(
                            `${root.getAttribute('data-kit-island')}:${(n as Element).tagName}`
                        )
                }
            }
        }).observe(document, { childList: true, subtree: true })
    })

    // Direct-load baseline for the plan page's handlers.
    await page.goto(BASE + PLAN, { waitUntil: 'networkidle' })
    await waitInteractive(page)
    const direct = boundByName((await islandState(page)).roots)

    documents = 0
    sockets.length = 0
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await waitInteractive(page)
    await page.waitForSelector('[data-testid="plan-presence"]')
    await page.waitForTimeout(400)
    // An edit on `/`: the planner model (persist) records it in the trace model (persist).
    await page
        .locator('[data-testid="planner-card"] button:has-text("Equip")')
        .first()
        .click()
    const traceBefore = await page
        .locator('[data-testid="trace-card"]')
        .innerText()
    await page.evaluate(() => {
        ;(window as unknown as { __armed: boolean }).__armed = true
        ;(
            document.querySelector(
                '[data-testid="plan-presence"]'
            ) as HTMLElement & { __mark?: number }
        ).__mark = 1
    })
    const planSocketsBefore = sockets.filter((s) => s.includes('/plan/')).length
    closed.length = 0
    const toPlan = await clickAndWaitNav(page, '[data-testid="nav-plan"]')
    check(
        new URL(page.url()).pathname === PLAN,
        'client nav / -> plan: URL',
        page.url()
    )
    check(documents === 1, 'client nav: no new document request', documents)
    check(
        (await page.title()).includes('voltar-main') ||
            (await page.title()).includes('Gear plan'),
        'title follows',
        await page.title()
    )
    const canonical = await page.getAttribute('link[rel="canonical"]', 'href')
    check(canonical?.endsWith(PLAN) === true, 'canonical follows', canonical)
    const removed = await page.evaluate(
        () => (window as unknown as { __removed: string[] }).__removed
    )
    // The trace shows the persisted model after the pass (one update from its
    // `init` view): its new entries may replace the empty state. Every other
    // island must claim its server DOM untouched.
    const replaced = removed.filter(
        (r) => !r.startsWith('trace:') && !r.startsWith('planner:')
    )
    check(
        replaced.length === 0,
        '0 new-page island nodes replaced (claimed, not client-rendered)',
        removed
    )
    const navState = await islandState(page)
    const navBound = boundByName(navState.roots)
    for (const [name, n] of Object.entries(direct)) {
        if (name === 'roomPresence') continue // one of them is the persisted live element
        check(
            navBound[name] === n,
            `handlers bound like a direct load: ${name}`,
            { nav: navBound[name], direct: n }
        )
    }
    const sameBadge = await page.evaluate(
        () =>
            (
                document.querySelector(
                    '[data-testid="plan-presence"]'
                ) as HTMLElement & { __mark?: number }
            ).__mark === 1
    )
    check(sameBadge, 'plan presence badge is the same DOM node (persist)')
    await page.waitForTimeout(800)
    const planSocketsAfter = sockets.filter((s) => s.includes('/plan/')).length
    check(
        planSocketsAfter === planSocketsBefore,
        'plan room socket not reopened',
        { planSocketsBefore, planSocketsAfter, sockets }
    )
    check(toPlan.persisted >= 1, 'persisted islands moved', toPlan.persisted)
    check(
        closed.includes('/live/room/page/LiveDemo'),
        "the old page's room closed after the handoff",
        closed
    )
    check(
        !closed.includes('/live/room/plan/voltar-main'),
        'the shared plan room stayed open',
        closed
    )
    const traceAfter = await page
        .locator('[data-testid="trace-card"]')
        .innerText()
    check(
        traceAfter.split('\n')[1] === traceBefore.split('\n')[1],
        'trace model persisted',
        {
            before: traceBefore.split('\n').slice(0, 3),
            after: traceAfter.split('\n').slice(0, 3),
        }
    )
    const focused = await page.evaluate(() => document.activeElement?.tagName)
    check(focused === 'H1', 'focus moved to the new page heading', focused)
    await page.waitForTimeout(100)
    const announced = await page.textContent('[data-kit-announcer]')
    check((announced ?? '').length > 0, 'title announced', announced)
    // Islands interactive after the nav: the planner takes an edit.
    await page
        .locator('[data-testid="planner-card"] button:has-text("Equip")')
        .first()
        .click()
    const traceAfterClick = await page
        .locator('[data-testid="trace-card"]')
        .innerText()
    check(
        traceAfterClick !== traceAfter,
        'planner interactive after client nav'
    )

    // Back / Forward with scroll.
    await page.evaluate(() => window.scrollTo(0, 600))
    await page.waitForTimeout(100)
    const tabDone = page.evaluate(
        () =>
            new Promise((r) =>
                window.addEventListener('kit:page-load', r, { once: true })
            )
    )
    await page.click('[data-testid="nav-demo"]')
    await tabDone
    check(new URL(page.url()).pathname === '/', 'client nav plan -> /')
    const back = page.evaluate(
        () =>
            new Promise((r) =>
                window.addEventListener('kit:page-load', r, { once: true })
            )
    )
    await page.goBack()
    await back
    const scrollBack = await page.evaluate(() => scrollY)
    check(
        new URL(page.url()).pathname === PLAN && Math.abs(scrollBack - 600) < 5,
        'Back restores page and scroll',
        scrollBack
    )
    const fwd = page.evaluate(
        () =>
            new Promise((r) =>
                window.addEventListener('kit:page-load', r, { once: true })
            )
    )
    await page.goForward()
    await fwd
    check(
        new URL(page.url()).pathname === '/' &&
            (await page.evaluate(() => scrollY)) === 0,
        'Forward'
    )
    check(documents === 1, 'still one document after Back/Forward', documents)

    // Soak: 24 navigations.
    const rKeys: number[] = []
    const times: number[] = []
    for (let i = 0; i < 24; i += 1) {
        const detail = await clickAndWaitNav(
            page,
            i % 2 === 0
                ? '[data-testid="nav-plan"]'
                : '[data-testid="nav-demo"]'
        )
        times.push(detail.totalMs)
        rKeys.push((await islandState(page)).rKeys)
    }
    check(documents === 1, 'soak: one document for 24 navigations', documents)
    check(rKeys.at(-1)! <= rKeys[1]! + 2, 'soak: _$HY.r does not grow', rKeys)
    if (rKeys.at(-1)! > rKeys[1]! + 2) {
        console.log(
            '     _$HY.r keys',
            await page.evaluate(() =>
                Object.keys(
                    (window as unknown as { _$HY: { r: object } })._$HY.r
                ).join(' ')
            )
        )
    }
    const heap = await page.evaluate(
        () =>
            (performance as unknown as { memory?: { usedJSHeapSize: number } })
                .memory?.usedJSHeapSize
    )
    console.log(
        '     soak totalMs',
        times.join(' '),
        'heap MB',
        heap ? Math.round(heap / 1e5) / 10 : '?'
    )
    await page
        .locator('[data-testid="planner-card"] button:has-text("Equip")')
        .first()
        .click()
    const sockNow = sockets.length
    console.log('     sockets opened overall', sockNow, sockets.join(' '))
    const cspViolations = await readCspViolations(page)
    check(cspViolations.length === 0, 'no CSP violations', cspViolations)
    check(errors.length === 0, 'no console errors or warnings', errors)
    await context.close()

    // ------------------------------------------------------ named sections
    // "app" (`/`, the plan page) and "account" (`/sign-in`, `/account`):
    // within a section a link swaps in place; across sections it is a full
    // load that drops the persisted badge, models and room sockets.
    {
        const ctx = await browser.newContext({ reducedMotion: 'reduce' })
        const p = await ctx.newPage()
        await trackCspViolations(p)
        const errs: string[] = []
        p.on('console', (m) => {
            if (m.type() === 'error' || m.type() === 'warning')
                errs.push(`${m.type()}: ${m.text().slice(0, 300)}`)
        })
        p.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`))
        let docs = 0
        p.on('request', (r) => {
            if (r.resourceType() === 'document') docs += 1
        })
        const opened: string[] = []
        const shut: string[] = []
        p.on('websocket', (ws) => {
            opened.push(new URL(ws.url()).pathname)
            ws.on('close', () => shut.push(new URL(ws.url()).pathname))
        })
        const navCount = () =>
            p.evaluate(
                () => (window as unknown as { __navs?: number }).__navs ?? 0
            )
        await p.addInitScript(() => {
            const w = window as unknown as { __navs: number }
            w.__navs = 0
            window.addEventListener('kit:page-load', () => (w.__navs += 1))
        })

        // Sign in on `/sign-in` (section "account"), then on to `/account`: same document.
        await p.goto(`${BASE}/sign-in?next=%2Faccount`, {
            waitUntil: 'networkidle',
        })
        await waitInteractive(p)
        const section = await p.getAttribute('html', 'data-kit-client-nav')
        check(
            section === 'account',
            'sign-in page runs the account section',
            section
        )
        docs = 0
        await p.fill('input[name="display_name"]', 'Section Tester')
        const signedIn = p.evaluate(
            () =>
                new Promise((r) =>
                    window.addEventListener('kit:page-load', r, { once: true })
                )
        )
        await p.click('[data-testid="sign-in-submit"]')
        await signedIn
        await p.waitForSelector('[data-testid="account-card"]')
        check(
            new URL(p.url()).pathname === '/account' && docs === 0,
            '/sign-in -> /account (signed in): same document',
            { url: p.url(), docs }
        )
        // Back to `/sign-in` (a signed-in visitor there is sent on to `next`,
        // `/account`, by the route guard): both swaps stay in this document.
        const back = p.evaluate(
            () =>
                new Promise((r) =>
                    window.addEventListener('kit:page-load', r, { once: true })
                )
        )
        await p.goBack()
        await back
        await p.waitForTimeout(500)
        check(
            docs === 0 && (await navCount()) >= 2,
            '/account <-> /sign-in (Back): same document',
            { url: p.url(), docs, navs: await navCount() }
        )

        // Across sections: `/account` -> `/` is a full load.
        await Promise.all([
            p.waitForURL(`${BASE}/`),
            p.click('[data-testid="nav-demo"]'),
        ])
        await waitInteractive(p)
        check(
            docs === 1 && (await navCount()) === 0,
            '/account -> / (another section): a full load',
            { docs }
        )
        check(
            (await p.getAttribute('html', 'data-kit-client-nav')) === 'app',
            '/ runs the app section'
        )

        // Inside "app": `/` <-> plan keeps the persisted presence socket.
        await p.waitForSelector('[data-testid="plan-presence"]')
        await p.waitForTimeout(400)
        const planOpened = () =>
            opened.filter((s) => s.includes('/plan/voltar-main')).length
        const before = planOpened()
        await clickAndWaitNav(p, '[data-testid="nav-plan"]')
        await clickAndWaitNav(p, '[data-testid="nav-demo"]')
        await p.waitForTimeout(800)
        check(
            docs === 1 && planOpened() === before && before >= 1,
            '/ <-> plan: same document, presence socket not reopened',
            { docs, before, after: planOpened() }
        )

        // `/` -> `/account`: a full load; the plan room socket closes, and nothing persisted survives.
        shut.length = 0
        await p.evaluate(() => {
            ;(
                document.querySelector(
                    '[data-testid="plan-presence"]'
                ) as HTMLElement & { __mark?: number }
            ).__mark = 1
        })
        await Promise.all([
            p.waitForURL(`${BASE}/account`),
            p.click('[data-testid="nav-account"]'),
        ])
        await waitInteractive(p)
        await p.waitForTimeout(500)
        check(
            docs === 2 && (await navCount()) === 0,
            '/ -> /account (another section): a full load',
            { docs }
        )
        check(
            shut.includes('/live/room/plan/voltar-main'),
            'crossing sections closes the persisted plan room socket',
            shut
        )
        check(
            (await p.locator('[data-testid="plan-presence"]').count()) === 0,
            'no persisted badge on the account page'
        )
        const sectionViolations = await readCspViolations(p)
        check(
            sectionViolations.length === 0,
            'sections: no CSP violations',
            sectionViolations
        )
        check(
            errs.length === 0,
            'sections: no console errors or warnings',
            errs
        )
        await ctx.close()
    }

    await checkInjectedScriptAndCursors(browser)
    await checkJsOff(browser)
} finally {
    await browser.close()
}
if (failures.length > 0) {
    console.error(`${failures.length} check(s) failed`)
    process.exit(1)
}
console.log('all checks passed')
