import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { PartPropsView } = await import('../../testing/part-props-view.tsx')
const { isIconName } = await import('./components/static.tsx')

const page = renderHtml({ view: PartPropsView, state: null })
const html = page.html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

/** The opening tag of the element with `data-testid` `id`. */
const tag = (id: string) =>
    new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? ''

describe('Text size and status variants (#1, #2)', () => {
    test('size adds its step class; md is the body size, no class', () => {
        expect(tag('text-xs')).toContain('class="ui-text ui-text--xs"')
        expect(tag('text-sm')).toContain('class="ui-text ui-text--sm"')
        expect(tag('text-md')).toContain('class="ui-text"')
        expect(tag('text-lg')).toContain('ui-text--strong')
        expect(tag('text-lg')).toContain('ui-text--lg')
    })

    test('danger, warning and success are variants', () => {
        expect(tag('text-danger')).toContain('ui-text--danger')
        expect(tag('text-warning')).toContain('ui-text--warning')
        expect(tag('text-success')).toContain('ui-text--success')
    })
})

describe('Notice icon and announce (#16, #17)', () => {
    test('an icon is drawn before the title only when asked for', () => {
        expect(html).toContain(
            '<div class="ui-notice-head"><svg class="ui-icon"'
        )
        expect(html.match(/ui-notice-head/g)).toHaveLength(1)
        expect(html).toContain(
            '<strong class="ui-heading ui-heading--3 ui-notice-title">Swapped</strong>'
        )
    })

    test('a danger notice is an alert unless announce="none"; announce="alert" makes any tone one', () => {
        expect(html).toMatch(
            /<div class="ui-notice ui-notice--danger"><strong[^>]*>Mighty/
        )
        expect(html).toMatch(
            /<div role="alert" class="ui-notice ui-notice--danger"><strong[^>]*>Failed/
        )
        expect(html).toMatch(
            /<div role="alert" class="ui-notice ui-notice--info"><strong[^>]*>Heads up/
        )
    })
})

describe('Card tone="muted" (#13)', () => {
    test('adds its class', () => {
        expect(tag('muted-card')).toContain('class="ui-card ui-card--muted"')
    })
})

describe('Bleed (#42)', () => {
    test('wraps its children in the bleed box', () => {
        expect(html).toContain(
            '<div class="ui-bleed"><p class="ui-text">Edge to edge</p></div>'
        )
    })
})

describe('LinkList row options (#33)', () => {
    test('a badge is drawn before the chevron; trailing="none" drops the chevron', () => {
        expect(html).toContain(
            '<span class="ui-badge ui-badge--danger">Update</span><span class="ui-link-list-chevron">'
        )
        expect(html.match(/ui-link-list-chevron/g)).toHaveLength(1)
    })
})

describe('ChoiceTiles span (#25)', () => {
    test('span="full" makes a tile span the row', () => {
        expect(
            html.match(/class="ui-choice-tile ui-choice-tile--full"/g)
        ).toHaveLength(1)
        expect(html.match(/class="ui-choice-tile"/g)).toHaveLength(2)
    })
})

describe('SegmentedControl variant (#28)', () => {
    test('track adds its class; chips (the default) does not', () => {
        expect(tag('track')).toContain(
            'class="ui-segmented ui-segmented--track"'
        )
        expect(tag('chips')).toContain('class="ui-segmented"')
    })
})

describe('icons (#11, #39)', () => {
    test('plus, minus and more-vertical are kit icons', () => {
        for (const name of ['plus', 'minus', 'more-vertical'])
            expect({ name, icon: isIconName(name) }).toEqual({
                name,
                icon: true,
            })
    })
})

describe('counts are a separate word in the accessible name (#31)', () => {
    test('a chips tab with a count is named "Party 6"; one without has no aria-label', () => {
        expect(html).toContain('aria-label="Party 6"')
        expect(html).toMatch(/<a href="\?show=box" class="ui-tab">Box<\/a>/)
        expect(page.getByRole('link', 'Party 6').attributes.href).toBe(
            '?show=party'
        )
    })

    test('a FilterBar chip and a TabBar badge are named the same way', () => {
        expect(
            page.getByRole('button', 'Shiny 2').attributes['data-testid']
        ).toBe('filter-shiny')
        expect(page.getByRole('link', 'Trade 2').attributes.href).toBe('/trade')
    })
})
