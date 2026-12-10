import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const { ClassicNavigationView, NavigationView, IdleTabBarView } =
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
            '<a href="?tab=shinies" aria-current="page" class="ui-tab ui-tab--active">shinies<span class="ui-tab-count">2</span></a>'
        )
        expect(chips.match(/aria-current="page"/g)).toHaveLength(1)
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
            /href="\/trade" aria-current="page" class="ui-tab-bar-item ui-tab-bar-item--active"><span class="ui-nav-icon" aria-hidden="true"><svg[^]*?<\/svg><\/span><span class="ui-tab-bar-label">Trade<\/span><span class="ui-tab-bar-badge">2<\/span>/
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
