import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const { ControlsView } =
    await import('../../testing/view-probe/controls-view.tsx')
const ui = await import('./index.ts')

const KIT_DIR = join(import.meta.dir, '../..')
const state = {
    size: 'large',
    shape: 'square',
    power: 5,
    level: 3,
    look: 'frost',
}
const page = () => renderHtml({ view: ControlsView, state })

describe('form controls', () => {
    test('/ui exports Select, SegmentedControl, Slider and NumberField', () => {
        expect(typeof ui.Select).toBe('function')
        expect(typeof ui.SegmentedControl).toBe('function')
        expect(typeof ui.Slider).toBe('function')
        expect(typeof ui.NumberField).toBe('function')
    })

    test('each control renders its native element with its role and accessible name', () => {
        const rendered = page()
        expect(rendered.getByRole('combobox', 'Size').tagName).toBe('SELECT')
        const group = rendered.getByRole('group', 'Shape')
        expect(group.tagName).toBe('FIELDSET')
        expect(group.children.some((el) => el.tagName === 'LEGEND')).toBe(true)
        expect(rendered.getByRole('radio', 'Round').attributes.type).toBe(
            'radio'
        )
        expect(rendered.getByRole('radio', 'Square').attributes.type).toBe(
            'radio'
        )
        expect(rendered.getByRole('slider', 'Power').attributes.type).toBe(
            'range'
        )
        expect(rendered.getByRole('spinbutton', 'Level').attributes.type).toBe(
            'number'
        )
    })

    test('each control has a name and sits in a posting form with its value, so JS-off posts it', () => {
        const rendered = page()
        expect(rendered.html).toContain('method="post"')
        expect(rendered.getByRole('combobox', 'Size').attributes.name).toBe(
            'size'
        )
        expect(rendered.html).toMatch(/<option[^>]*value="large"[^>]*selected/)
        expect(rendered.getByRole('radio', 'Square').attributes.name).toBe(
            'shape'
        )
        expect(
            rendered.getByRole('radio', 'Square').attributes.checked
        ).toBeDefined()
        expect(
            rendered.getByRole('radio', 'Round').attributes.checked
        ).toBeUndefined()
        const power = rendered.getByRole('slider', 'Power').attributes
        expect([power.name, power.value]).toEqual(['power', '5'])
        const level = rendered.getByRole('spinbutton', 'Level').attributes
        expect([level.name, level.value]).toEqual(['level', '3'])
    })

    test('Slider and NumberField take min, max and step', () => {
        const rendered = page()
        const power = rendered.getByRole('slider', 'Power').attributes
        expect([power.min, power.max, power.step]).toEqual(['0', '10', '2'])
        const level = rendered.getByRole('spinbutton', 'Level').attributes
        expect([level.min, level.max, level.step]).toEqual(['1', '80', '5'])
    })

    test('ChoiceTiles: native radios of one name, named by the tile, the checked one from value, each with its media', () => {
        const rendered = page()
        const frost = rendered.getByRole('radio', 'Frost')
        expect(frost.attributes.name).toBe('look')
        expect(frost.attributes.checked).toBeDefined()
        expect(
            rendered.getByRole('radio', 'Ember').attributes.checked
        ).toBeUndefined()
        expect(rendered.html).toMatch(/ui-choice-tile-media[^>]*><b[^>]*>E</)
        expect(rendered.getByRole('group', 'Look').tagName).toBe('FIELDSET')
    })

    test('SegmentedControl asideOptions are radios of the same name, apart from the segments', () => {
        const rendered = page()
        expect(rendered.getByRole('radio', 'No shape').attributes.name).toBe(
            'shape'
        )
        expect(rendered.html).toMatch(
            /class="ui-segmented-aside"><label [^>]*class="ui-segmented-option ui-segmented-option--aside"/
        )
    })

    test('none of the controls renders a style attribute', () => {
        expect(page().html).not.toMatch(/\sstyle=/)
    })
})

describe('form controls in a view probe', () => {
    const out = runViewProbe({
        probe: join(KIT_DIR, 'testing/view-probe/controls.view.probe.tsx'),
    }) as {
        afterChanges: Array<Record<string, unknown>>
        afterKeys: Array<Record<string, unknown>>
    }

    test('changing each control sends its change Message with the new value', () => {
        expect(out.afterChanges).toEqual([
            { _tag: 'SizeChosen', value: 'large' },
            { _tag: 'ShapeChosen', value: 'square' },
            { _tag: 'PowerChanged', value: 8 },
            { _tag: 'LevelChanged', value: 42 },
            { _tag: 'ShapeChosen', value: 'none' },
            { _tag: 'LookChosen', value: 'frost' },
        ])
    })

    test('arrow keys step the slider by its step', () => {
        expect(out.afterKeys).toEqual([
            { _tag: 'PowerChanged', value: 7 },
            { _tag: 'PowerChanged', value: 3 },
        ])
    })
})
