import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const ui = await import('./index.ts')
const { PopoverView } =
    await import('../../testing/view-probe/popover-view.tsx')

const KIT_DIR = join(import.meta.dir, '../..')

const tags = (html: string): string[] => html.match(/<[a-z][^>]*>/g) ?? []
const attr = (tag: string, name: string): string | undefined =>
    new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
const hasBare = (tag: string, name: string): boolean =>
    new RegExp(`\\s${name}(\\s|=|/?>)`).test(tag)

const page = renderHtml({ view: PopoverView, state: {}, send: () => {} })

describe('Popover and Tooltip', () => {
    test('/ui exports Popover and Tooltip', () => {
        expect(typeof ui.Popover).toBe('function')
        expect(typeof ui.Tooltip).toBe('function')
    })

    test('Popover renders a trigger button linked by popovertarget to an element with the popover attribute', () => {
        expect(() => page.getByRole('button', 'Details')).not.toThrow()
        const trigger = tags(page.html).find(
            (tag) => tag.startsWith('<button') && hasBare(tag, 'popovertarget')
        )
        expect(trigger).toBeDefined()
        const id = attr(trigger ?? '', 'popovertarget')
        expect(id).toBeTruthy()
        const target = tags(page.html).find(
            (tag) => attr(tag, 'id') === id && hasBare(tag, 'popover')
        )
        expect(target).toBeDefined()
        expect(page.html).toContain('Gear details')
    })

    test("a text trigger's markup is today's: its label is its text", () => {
        expect(page.html).toMatch(
            /<button(?: _hk=[^ ]+)? type="button" class="ui-button" popovertarget="[^"]+">Details<\/button>/
        )
    })

    test('an icon trigger shows the icon and is named by label alone', () => {
        const button = page.getByRole('button', 'Options for Lyra')
        expect(button.attributes['aria-label']).toBe('Options for Lyra')
        const trigger =
            /<button[^>]*aria-label="Options for Lyra"[^>]*>([^]*?)<\/button>/.exec(
                page.html
            )
        expect(trigger?.[1]).toMatch(
            /^<svg(?: _hk=[^ ]+)? class="ui-icon"[^>]*aria-hidden="true"/
        )
        expect(trigger?.[1]).not.toContain('Options for Lyra')
        expect(trigger?.[0]).toContain('ui-popover-trigger--icon')
        expect(page.html).toContain("Lyra's options")
    })

    test('Tooltip renders its text in a role="tooltip" element that the trigger references with aria-describedby', () => {
        const trigger = tags(page.html).find((tag) =>
            hasBare(tag, 'aria-describedby')
        )
        expect(trigger).toBeDefined()
        const id = attr(trigger ?? '', 'aria-describedby')
        const tip = tags(page.html).find((tag) => attr(tag, 'id') === id)
        expect(tip).toBeDefined()
        expect(attr(tip ?? '', 'role')).toBe('tooltip')
        expect(page.html).toMatch(/role="tooltip"[^>]*>\s*Help text/)
    })
})

describe('Tooltip in a view probe', () => {
    const out = runViewProbe({
        probe: join(KIT_DIR, 'testing/view-probe/tooltip.view.probe.tsx'),
    }) as {
        initial: boolean
        afterHover: boolean
        afterHoverEscape: boolean
        afterFocus: boolean
        afterFocusEscape: boolean
        afterTipHover: boolean
        afterTipLeave: boolean
        afterLeaveWhileFocused: boolean
        afterBlur: boolean
    }

    test('the tooltip is closed at first and opens on hover', () => {
        expect(out.initial).toBe(false)
        expect(out.afterHover).toBe(true)
    })

    test('the tooltip opens on focus', () => {
        expect(out.afterFocus).toBe(true)
    })

    test('the tooltip stays open while the pointer crosses to the tip, and closes when it leaves', () => {
        expect(out.afterTipHover).toBe(true)
        expect(out.afterTipLeave).toBe(false)
    })

    test('the tooltip stays open when the pointer leaves a focused trigger, and closes on blur', () => {
        expect(out.afterLeaveWhileFocused).toBe(true)
        expect(out.afterBlur).toBe(false)
    })

    test('Escape closes the tooltip', () => {
        expect(out.afterHoverEscape).toBe(false)
        expect(out.afterFocusEscape).toBe(false)
    })
})

describe('the rules guide', () => {
    test('records the native open-state exception for details and popover, dated 2026-12-07', () => {
        const rules = readFileSync(
            join(KIT_DIR, 'docs/ui-kit-rules.md'),
            'utf8'
        )
        const decisions = rules.slice(rules.indexOf('## Owner decisions'))
        const line = decisions
            .split('\n')
            .find(
                (l) =>
                    l.includes('(2026-12-07)') &&
                    /<details>|`details`|details element/i.test(l) &&
                    /popover/i.test(l)
            )
        expect(line).toBeDefined()
    })
})
