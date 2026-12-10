import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { PartPropsRound4View } =
    await import('../../testing/part-props-round-4-view.tsx')
const ui = await import('./index.ts')

const page = renderHtml({ view: PartPropsRound4View, state: null })
const html = page.html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

/** The opening tag of the element with `data-testid` `id`. */
const tag = (id: string) =>
    new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? ''

describe('#981 exports', () => {
    test('/ui exports Strong, List and ListItem', () => {
        expect(ui.Strong).toBeFunction()
        expect(ui.List).toBeFunction()
        expect(ui.ListItem).toBeFunction()
    })
})

describe('#981 Strong and List/ListItem (items 1, 2)', () => {
    test('Strong renders an inline <strong class="ui-strong">', () => {
        expect(html).toContain(
            '<strong class="ui-strong" data-testid="inline-strong">BLOCK</strong>'
        )
    })

    test('List defaults to bullet <ul> and supports numbered <ol> with ListItem', () => {
        expect(tag('bullet-list')).toBe(
            '<ul class="ui-list ui-list--bullet" data-testid="bullet-list">'
        )
        expect(tag('bullet-item')).toBe(
            '<li class="ui-list-item" data-testid="bullet-item">'
        )
        expect(tag('numbered-list')).toBe(
            '<ol class="ui-list ui-list--numbered" data-testid="numbered-list">'
        )
    })
})

describe('#981 Space 2xs and Header media (items 4, 6)', () => {
    test('Stack gap="2xs" adds ui-stack--gap-2xs', () => {
        expect(html).toContain('<div class="ui-stack ui-stack--gap-2xs">')
    })

    test('Header with media wraps media before the text block in ui-header-body', () => {
        expect(html).toMatch(
            /<div class="ui-header-body"><div class="ui-header-media"><span role="img" aria-label="Jonah's account" data-testid="header-avatar" class="ui-avatar ui-avatar--lg">[^]*?<\/span><\/div><div class="ui-header-main"><h1 class="ui-heading ui-heading--1 ui-header-title--display">Jonah<\/h1>/
        )
    })
})

describe('#981 Notice neutral tone and Disclosure marker (items 9, 10)', () => {
    test('Notice tone="neutral" is quiet by default and announces only with announce="alert"', () => {
        expect(html).toMatch(
            /<div class="ui-notice ui-notice--neutral"><strong[^>]*>Heard from/
        )
        expect(html).toMatch(
            /<div role="alert" class="ui-notice ui-notice--neutral"><strong[^>]*>Neutral alert/
        )
    })

    test('Disclosure marker="start" keeps default class; marker="end" adds ui-disclosure--marker-end', () => {
        expect(html).toContain(
            '<details class="ui-disclosure"><summary class="ui-disclosure-summary">Default marker</summary>'
        )
        expect(html).toContain(
            '<details class="ui-disclosure ui-disclosure--marker-end"><summary class="ui-disclosure-summary">End marker</summary>'
        )
    })
})

describe('#981 Badge variant solid (item 12)', () => {
    test('soft (default) adds no extra variant class; solid adds ui-badge--solid alongside any tone', () => {
        expect(tag('badge-soft')).toContain('class="ui-badge ui-badge--danger"')
        expect(tag('badge-danger-solid')).toContain(
            'class="ui-badge ui-badge--danger ui-badge--solid"'
        )
        expect(tag('badge-info-solid')).toContain(
            'class="ui-badge ui-badge--info ui-badge--solid"'
        )
    })
})

describe('#981 StickyBottomBar fill and omitted empty slots (item 15)', () => {
    test('empty slot divs are omitted and non-empty groups carry their slot class', () => {
        expect(html).toContain(
            '<div class="ui-bottom-bar" data-testid="bar-center-only"><div class="ui-bottom-bar-group ui-bottom-bar-group--center"><p class="ui-text">Centered</p></div></div>'
        )
        expect(html).toContain(
            '<div class="ui-bottom-bar" data-testid="bar-right-only"><div class="ui-bottom-bar-group ui-bottom-bar-group--right"><p class="ui-text">Right</p></div></div>'
        )
    })

    test('fill="full" adds ui-bottom-bar--full with zero empty sibling groups', () => {
        expect(html).toContain(
            '<div class="ui-bottom-bar ui-bottom-bar--full" data-testid="bar-full"><div class="ui-bottom-bar-group ui-bottom-bar-group--center"><p class="ui-text">Full action</p></div></div>'
        )
    })
})

describe('#981 LinkList plain rows and Image icon (item 20)', () => {
    test('mixed list stays in <nav>; linked row has <a>, solid badge and chevron, plain row has <div> and no chevron', () => {
        const mixed =
            /<nav class="ui-link-list" aria-label="Season drops">[^]*?<\/nav>/.exec(
                html
            )?.[0] ?? ''
        expect(mixed).not.toBe('')
        expect(mixed).toMatch(
            /<a href="\/drops\/pikachu" data-testid="linked-drop" class="ui-link-list-row">[^]*?<img class="ui-image" src="\/pikachu\.png"[^]*?<span class="ui-badge ui-badge--danger ui-badge--solid">New<\/span><span class="ui-link-list-chevron">/
        )
        expect(mixed).toMatch(
            /<div data-testid="plain-drop" class="ui-link-list-row">[^]*?<span class="ui-image-frame">[^]*?<\/div>/
        )
        // Only the linked row draws a chevron.
        expect(mixed.match(/ui-link-list-chevron/g)).toHaveLength(1)
    })

    test('all-plain list omits <nav>, renders <div class="ui-link-list"> with labelled <ul>', () => {
        expect(html).not.toContain('aria-label="All plain rows"><ul')
        expect(html).toContain(
            '<div class="ui-link-list"><ul class="ui-link-list-rows" aria-label="All plain rows">'
        )
        expect(tag('only-plain-one')).toBe(
            '<div data-testid="only-plain-one" class="ui-link-list-row">'
        )
    })
})

describe('#981 BarChart per-bar max and stackBelow="none" (item 21)', () => {
    test('stackBelow="none" adds ui-bar-list--no-stack; each bar scales to positive item.max, falls back when <= 0, and clamps to 100', () => {
        expect(html).toContain(
            '<div class="ui-bar-list ui-bar-list--stat ui-bar-list--no-stack">'
        )
        // HP: 50 / 100 => 50
        expect(html).toContain(
            '<span>HP</span><svg class="ui-bar-track" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><rect class="ui-bar-fill" x="0" y="0" height="12" width="50"></rect></svg><span class="ui-bar-value">50 / 100</span>'
        )
        // Attack: max=0 falls back to chart max=200 => 100 / 200 => 50
        expect(html).toContain(
            '<span>Attack</span><svg class="ui-bar-track" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><rect class="ui-bar-fill" x="0" y="0" height="12" width="50"></rect></svg><span class="ui-bar-value">100 / 200</span>'
        )
        // Speed: 250 / 150 => 167 clamped to 100
        expect(html).toContain(
            '<span>Speed</span><svg class="ui-bar-track" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><rect class="ui-bar-fill" x="0" y="0" height="12" width="100"></rect></svg><span class="ui-bar-value">250 / 150</span>'
        )
    })
})
