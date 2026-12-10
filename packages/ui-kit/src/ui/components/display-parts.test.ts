import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../../test/solid-preload.ts')
const { ClassicBarChartView, DisplayPartsView } =
    await import('../../../testing/display-parts-view.tsx')

const html = renderHtml({ view: DisplayPartsView, state: null }).html.replace(
    / _hk=[^ >]+/g,
    ''
)
/** The opening tag of the element with `data-testid` `id`. */
const tag = (id: string) =>
    new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? ''

describe('Avatar', () => {
    test('is an image named by its label, with a size class, and no link without href', () => {
        const plain = tag('plain')
        expect(plain).toMatch(/^<span/)
        expect(plain).toContain('role="img"')
        expect(plain).toContain('aria-label="Your account"')
        expect(plain).toMatch(/class="ui-avatar ui-avatar--sm"/)
    })

    test('with href it is a link named by its label, its letters decorative', () => {
        const linked = tag('linked')
        expect(linked).toMatch(/^<a/)
        expect(linked).toContain('href="/account"')
        expect(linked).toContain('aria-label="Lyra\'s account"')
        expect(linked).toMatch(/ui-avatar--xl/)
        expect(linked).toMatch(/ui-avatar--square/)
        expect(html).toMatch(
            /<span class="ui-avatar-initial" aria-hidden="true">lb<\/span>/
        )
    })
})

describe('Avatar font', () => {
    test('is a theme token, not a prop: the letters read --ui-avatar-font', async () => {
        const css = await Bun.file(
            new URL('../styles/display.css', import.meta.url)
        ).text()
        expect(css).toMatch(/font-family: var\(--ui-avatar-font\);/)
        expect(css).not.toContain('ui-avatar--body')
        const tokens = await Bun.file(
            new URL('../styles/tokens.css', import.meta.url)
        ).text()
        expect(tokens).not.toContain('--ui-avatar-body-font')
    })
})

describe('StatusDot', () => {
    test('has its tone class, an aria-hidden dot and the words', () => {
        expect(tag('on')).toMatch(/class="ui-status-dot ui-status-dot--online"/)
        expect(tag('off')).toMatch(/ui-status-dot--offline/)
        expect(html).toMatch(
            /data-testid="on"[^>]*><span class="ui-status-dot-mark" aria-hidden="true"><\/span><span>Online now<\/span>/
        )
    })
})

describe('StatusDot with only a dot', () => {
    test('is an image named by label, its dot alone with no words', () => {
        const page = renderHtml({ view: DisplayPartsView, state: null })
        const dot = page.getByRole('img', 'Online now')
        expect(dot.attributes['data-testid']).toBe('dot-only')
        expect(html).toMatch(
            /data-testid="dot-only" class="ui-status-dot ui-status-dot--online" role="img" aria-label="Online now"><span class="ui-status-dot-mark" aria-hidden="true"><\/span><\/span>/
        )
    })
})

describe('Badge', () => {
    test('tone="strong" adds its class', () => {
        expect(tag('owner')).toMatch(/class="ui-badge ui-badge--strong"/)
    })
})

describe('BarChart', () => {
    /** Markup with Solid's hydration keys and markers left out. */
    const bare = (markup: string) =>
        markup.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

    test("today's props render today's markup", () => {
        expect(
            bare(renderHtml({ view: ClassicBarChartView, state: null }).html)
        ).toBe(
            '<div class="ui-bar-list"><div class="ui-bar-row"><span>Haste</span><svg class="ui-bar-track" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><rect class="ui-bar-fill" x="0" y="0" height="12" width="50"></rect></svg><span class="ui-bar-value">50%</span></div></div>'
        )
    })

    test('variant="stat" adds its class; valueText is the value shown, scaled to max', () => {
        const stat = bare(html)
        expect(stat).toContain('<div class="ui-bar-list ui-bar-list--stat">')
        expect(stat).toContain(
            '<span>HP</span><svg class="ui-bar-track" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><rect class="ui-bar-fill" x="0" y="0" height="12" width="18"></rect></svg><span class="ui-bar-value">45 / 255</span>'
        )
        // With no valueText, the value and its unit, as before.
        expect(stat).toContain('<span class="ui-bar-value">49</span>')
    })

    test('the list is an inline-size container; a stat row stacks below xs; bars read their tokens', async () => {
        const css = (
            await Bun.file(
                new URL('../styles/display.css', import.meta.url)
            ).text()
        ).replace(/\/\*[^]*?\*\//g, '')
        const rule = (selector: string) =>
            new RegExp(
                `(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`
            ).exec(css)?.[1] ?? ''
        expect(rule('.ui-bar-list')).toContain('container-type: inline-size')
        expect(rule('.ui-bar-row')).toContain(
            'grid-template-columns: var(--ui-bar-label-width) minmax(0, 1fr) 74px'
        )
        expect(rule('.ui-bar-track')).toContain('height: var(--ui-bar-height)')
        expect(rule('.ui-bar-track')).toContain(
            'background: var(--ui-bar-track)'
        )
        expect(rule('.ui-bar-fill')).toContain('fill: var(--ui-bar-fill)')
        const narrow = css.slice(css.indexOf('@container (max-width: 22rem)'))
        expect(narrow).toMatch(
            /\.ui-bar-list--stat:not\(\.ui-bar-list--no-stack\) \.ui-bar-row\s*\{/
        )
        const components = await Bun.file(
            new URL('../styles/components.css', import.meta.url)
        ).text()
        expect(components).not.toContain('.ui-bar-')
    })
})

describe('body text', () => {
    test("Text reads --ui-body-size and the page --ui-body-leading, which default to today's look", async () => {
        const read = (name: string) =>
            Bun.file(new URL(`../styles/${name}`, import.meta.url)).text()
        const [components, base, tokens] = await Promise.all([
            read('components.css'),
            read('base.css'),
            read('tokens.css'),
        ])
        expect(/\.ui-text \{([^}]*)\}/.exec(components)?.[1]).toContain(
            'font-size: var(--ui-body-size)'
        )
        expect(/html,\s*body \{([^}]*)\}/.exec(base)?.[1]).toContain(
            'line-height: var(--ui-body-leading)'
        )
        expect(tokens).toContain('--ui-body-size: 0.9rem;')
        expect(tokens).toContain('--ui-body-leading: 1.5;')
    })
})

describe('the display stylesheet', () => {
    test('reads the part tokens for each look', async () => {
        const css = await Bun.file(
            new URL('../styles/display.css', import.meta.url)
        ).text()
        for (const token of [
            '--ui-header-display-size',
            '--ui-header-eyebrow-color',
            '--ui-avatar-bg',
            '--ui-avatar-square-radius',
            '--ui-status-dot-online',
            '--ui-status-dot-offline',
            '--ui-badge-strong-bg',
        ])
            expect(css).toContain(`var(${token})`)
    })
})
