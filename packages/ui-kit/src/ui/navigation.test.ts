import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const { ClassicNavigationView, LinkView, NavigationView, IdleTabBarView } =
    await import('../../testing/navigation-view.tsx')

/** Markup with Solid's hydration keys and markers left out. */
const bare = (html: string) =>
    html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')
const render = (view: typeof NavigationView) =>
    bare(renderHtml({ view, state: null }).html)

const html = render(NavigationView)
/** The element whose opening tag carries `aria-label="label"`, up to its close. */
const navNamed = (label: string) =>
    new RegExp(`<nav[^>]*aria-label="${label}"[^>]*>[^]*?</nav>`).exec(
        html
    )?.[0] ?? ''

describe("today's props render today's markup", () => {
    test('NavBar and Tabs', () => {
        expect(render(ClassicNavigationView)).toBe(
            '<section><nav class="ui-navbar" aria-label="Primary navigation"><div class="ui-navbar-brand"><span class="ui-navbar-title">Kit</span><div class="ui-navbar-links"><a href="/a" aria-current="page" class="ui-navlink ui-navlink--active"><span>A</span></a></div></div></nav><nav class="ui-tabs" aria-label="Sections"><a href="?tab=one" aria-current="page" class="ui-tab ui-tab--active">one</a></nav></section>'
        )
    })
})

describe('NavBar', () => {
    test('with logo and brandHref draws the logo and a brand link; bar adds its class', () => {
        const nav = navNamed('Primary navigation')
        expect(nav).toMatch(/^<nav class="ui-navbar ui-navbar--bar"/)
        expect(nav).toMatch(
            /<span class="ui-navbar-logo"><svg data-testid="logo"[^>]*><\/svg><\/span><a class="ui-navbar-title" href="\/">Heroes<\/a>/
        )
    })
})

describe('Tabs', () => {
    test('variant and overflow add their classes; a count follows the label', () => {
        expect(navNamed('Admin sections')).toMatch(
            /^<nav class="ui-tabs ui-tabs--underline ui-tabs--scroll"/
        )
        expect(navNamed('Admin sections')).toContain(
            'invites<span class="ui-tab-count">3</span></a>'
        )
        expect(navNamed('Whose')).toMatch(/class="ui-tabs ui-tabs--segmented"/)
    })

    test('chips are links with counts, the active one aria-current', () => {
        const chips = navNamed('Show')
        expect(chips).toMatch(/class="ui-tabs ui-tabs--chips"/)
        expect(chips).toContain(
            '<a href="?tab=shinies" aria-current="page" aria-label="shinies 2" class="ui-tab ui-tab--active">shinies<span class="ui-tab-count">2</span></a>'
        )
        expect(chips.match(/aria-current="page"/g)).toHaveLength(1)
    })
})

describe('an unlinked tab', () => {
    test('is a link-role <a> with no href, aria-disabled, no tabindex, never current', () => {
        const trades = navNamed('Trades')
        expect(trades).toContain(
            '<a role="link" aria-disabled="true" aria-label="Wanted 0" class="ui-tab ui-tab--unlinked">Wanted<span class="ui-tab-count">0</span></a>'
        )
        expect(trades).not.toContain('tabindex')
        expect(trades.match(/href=/g)).toHaveLength(1)
        // The view marks it Active: with no link, it is still never current.
        expect(trades).not.toContain('aria-current')
        expect(trades).not.toContain('ui-tab--active')
    })

    test('focusId names the first linked tab, never an unlinked one', () => {
        expect(navNamed('Trades')).toContain(
            '<a href="?tab=offers" data-focus-id="trades" aria-label="offers 4" class="ui-tab">'
        )
    })
})

describe('chip colours', () => {
    const read = (name: string) =>
        Bun.file(new URL(`./styles/${name}`, import.meta.url)).text()
    /** The declarations of the rule whose selector is exactly `selector`. */
    const rule = (css: string, selector: string) =>
        new RegExp(
            `(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')}\\s*\\{([^}]*)\\}`
        ).exec(css.replace(/\/\*[^]*?\*\//g, ''))?.[1] ?? ''

    test('a chip and the active chip read their six tokens', async () => {
        const css = await read('navigation.css')
        const chip = rule(css, '.ui-tabs--chips > .ui-tab')
        expect(chip).toContain('background: var(--ui-tabs-chips-bg)')
        expect(chip).toContain('color: var(--ui-tabs-chips-text)')
        expect(chip).toContain('border: 1px solid var(--ui-tabs-chips-border)')
        const active = rule(css, '.ui-tabs--chips > .ui-tab--active')
        expect(active).toContain('background: var(--ui-tabs-chips-active-bg)')
        expect(active).toContain('color: var(--ui-tabs-chips-active-text)')
        expect(active).toContain(
            'border-color: var(--ui-tabs-chips-active-border)'
        )
    })

    test("the chip tokens default to today's look", async () => {
        const tokens = await Bun.file(
            new URL('./styles/tokens.css', import.meta.url)
        ).text()
        for (const [token, value] of [
            ['--ui-tabs-chips-bg', 'var(--bg-surface)'],
            ['--ui-tabs-chips-text', 'var(--text-muted)'],
            ['--ui-tabs-chips-border', 'var(--border)'],
            ['--ui-tabs-chips-active-bg', 'var(--accent-soft)'],
            ['--ui-tabs-chips-active-text', 'var(--accent)'],
            [
                '--ui-tabs-chips-active-border',
                'color-mix(in srgb, var(--accent) 45%, transparent)',
            ],
        ])
            expect(tokens).toContain(`${token}: ${value};`)
    })

    test('an unlinked tab takes no pointer, so it has no hover', async () => {
        const css = await read('navigation.css')
        expect(rule(css, '.ui-tab--unlinked')).toContain('pointer-events: none')
    })
})

describe('Link', () => {
    const links = render(LinkView)

    test("the default link's markup is today's", () => {
        expect(links).toContain('<a href="/a" class="ui-link">A</a>')
    })

    test('variant="plain" adds its class', () => {
        expect(links).toContain(
            '<a href="/trainers/lyra" data-testid="row" class="ui-link ui-link--plain"><strong>Lyra</strong></a>'
        )
    })

    test('a plain link inherits its colour, has no underline, and reads its hover and focus tokens', async () => {
        const css = (
            await Bun.file(
                new URL('./styles/navigation.css', import.meta.url)
            ).text()
        ).replace(/\/\*[^]*?\*\//g, '')
        const rule = (selector: string) =>
            new RegExp(
                `(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`
            ).exec(css)?.[1] ?? ''
        expect(rule('.ui-link--plain')).toContain('color: inherit')
        expect(rule('.ui-link--plain')).toContain('text-decoration: none')
        expect(rule('.ui-link--plain:hover')).toContain(
            'background: var(--ui-link-plain-hover-bg)'
        )
        expect(rule('.ui-link--plain:focus-visible')).toContain(
            'outline: 2px solid var(--ui-link-plain-focus-ring)'
        )
    })
})

describe('NavBar brand', () => {
    test('the title reads the brand size, weight and tracking tokens', async () => {
        const css = await Bun.file(
            new URL('./styles/navigation.css', import.meta.url)
        ).text()
        const title = /\.ui-navbar-title\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
        expect(title).toContain('font-size: var(--ui-navbar-brand-size)')
        expect(title).toContain('font-weight: var(--ui-navbar-brand-weight)')
        expect(title).toContain(
            'letter-spacing: var(--ui-navbar-brand-tracking)'
        )
        const tokens = await Bun.file(
            new URL('./styles/tokens.css', import.meta.url)
        ).text()
        expect(tokens).toContain('--ui-navbar-brand-size: 0.94rem;')
        expect(tokens).toContain('--ui-navbar-brand-weight: 700;')
        expect(tokens).toContain('--ui-navbar-brand-tracking: -0.01em;')
    })
})

describe('FilterBar', () => {
    test('takes its accessible name from label', () => {
        expect(html).toContain(
            '<div class="ui-filterbar" role="group" aria-label="Kinds">'
        )
    })
})

describe('LinkList', () => {
    test('one link row per item, with its icon, hint and chevron', () => {
        const list = navNamed('More')
        expect(list.match(/<a /g)).toHaveLength(2)
        expect(list.match(/ui-link-list-chevron/g)).toHaveLength(2)
        expect(list).toMatch(
            /<a href="\/settings" class="ui-link-list-row"><span class="ui-nav-icon" aria-hidden="true"><svg[^]*?<\/svg><\/span><span class="ui-link-list-text"><span class="ui-link-list-label">Settings<\/span><span class="ui-link-list-hint">Theme and account<\/span><\/span>/
        )
        expect(list).toMatch(
            /<a href="\/help" class="ui-link-list-row"><span class="ui-link-list-text"><span class="ui-link-list-label">Help<\/span><\/span>/
        )
    })
})

describe('TabBar', () => {
    test('a spacer, then a nav of links in order, each icon over label, one aria-current', () => {
        expect(html).toMatch(
            /<div class="ui-tab-bar-spacer" aria-hidden="true"><\/div><nav class="ui-tab-bar" aria-label="Main">/
        )
        const bar = navNamed('Main')
        const hrefs = [...bar.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1])
        expect(hrefs).toEqual(['/', '/trade', '/more'])
        expect(bar.match(/aria-current="page"/g)).toHaveLength(1)
        expect(bar).toMatch(
            /href="\/trade" aria-label="Trade 2" aria-current="page" class="ui-tab-bar-item ui-tab-bar-item--active"><span class="ui-nav-icon" aria-hidden="true"><svg[^]*?<\/svg><\/span><span class="ui-tab-bar-label">Trade<\/span><span class="ui-tab-bar-badge">2<\/span>/
        )
        expect(bar).toContain(
            '<span class="ui-nav-icon" aria-hidden="true"><svg data-testid="own-icon"'
        )
    })

    test('no aria-current when no item is active', () => {
        expect(render(IdleTabBarView)).not.toContain('aria-current')
    })
})

describe('navigation styles', () => {
    const read = (name: string) =>
        Bun.file(new URL(`./styles/${name}`, import.meta.url)).text()

    test('the tab bar has its own view-transition-name, inside the reduced-motion guard', async () => {
        const css = await read('transitions.css')
        const guarded = css.slice(
            css.indexOf('@media (prefers-reduced-motion: no-preference)')
        )
        expect(guarded).toMatch(
            /\.ui-tab-bar\s*\{\s*view-transition-name:\s*ui-tab-bar;/
        )
    })

    test('a scroll row does not wrap; the bar and its spacer share one height', async () => {
        const css = await read('navigation.css')
        expect(css).toMatch(/\.ui-tabs--scroll\s*\{[^}]*flex-wrap:\s*nowrap;/)
        const height =
            'height: calc(var(--ui-tab-bar-height) + env(safe-area-inset-bottom));'
        expect(css).toMatch(
            new RegExp(
                `\\.ui-tab-bar-spacer\\s*\\{[^}]*${height.replace(/[()+-]/g, '\\$&')}`
            )
        )
        expect(css).toMatch(
            new RegExp(
                `\\.ui-tab-bar\\s*\\{[^}]*${height.replace(/[()+-]/g, '\\$&')}`
            )
        )
        expect(css).toMatch(
            /\.ui-tab-bar-label\s*\{[^}]*text-overflow:\s*ellipsis/
        )
    })
})

describe('LinkList looks: tokens', () => {
    const read = (name: string) =>
        Bun.file(new URL(`styles/${name}`, import.meta.url))
            .text()
            .then((css) => css.replace(/\/\*[^]*?\*\//g, ''))

    test('the inset box border width is a token, 1px by default', async () => {
        const rows =
            /\.ui-link-list-rows \{([^}]*)\}/.exec(
                await read('navigation.css')
            )?.[1] ?? ''
        expect(rows).toContain(
            'border: var(--ui-link-list-inset-border-width) solid var(--border)'
        )
        expect(await read('tokens.css')).toContain(
            '--ui-link-list-inset-border-width: 1px;'
        )
    })

    test("a row's icon becomes a tile by tokens, off by default", async () => {
        const icon =
            /\.ui-link-list-row \.ui-nav-icon \{([^}]*)\}/.exec(
                await read('navigation.css')
            )?.[1] ?? ''
        for (const line of [
            'color: var(--ui-link-list-icon-color)',
            'background: var(--ui-link-list-icon-bg)',
            'inline-size: var(--ui-link-list-icon-size)',
            'block-size: var(--ui-link-list-icon-size)',
            'border-radius: var(--ui-link-list-icon-radius)',
        ])
            expect(icon).toContain(line)
        const tokens = await read('tokens.css')
        expect(tokens).toContain('--ui-link-list-icon-size: auto;')
        expect(tokens).toContain('--ui-link-list-icon-bg: transparent;')
        expect(tokens).toContain(
            '--ui-link-list-icon-color: var(--text-muted);'
        )
    })
})
