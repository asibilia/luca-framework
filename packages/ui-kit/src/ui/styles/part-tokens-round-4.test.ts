import { describe, expect, test } from 'bun:test'

import {
    declared,
    resolved,
    SHEETS,
    tokenDefault,
} from '../../../testing/css-rules.ts'

/**
 * #981 (round 4): every new token is read by its part's CSS, and with every
 * token left at its default the part resolves to alpha.17's value (or the
 * documented default for new parts/variants). Columns: selector, property,
 * declared value now, and expected resolved baseline.
 */
const ROWS: readonly (readonly [string, string, string, string])[] = [
    // Item 1: Strong
    ['.ui-strong', 'font-weight', 'var(--ui-text-strong-weight)', '600'],
    // Item 2: List and ListItem
    ['.ui-list', 'gap', 'var(--ui-list-gap)', 'var(--ui-space-xs)'],
    ['.ui-list', 'padding-inline-start', 'var(--ui-list-indent)', '1.4em'],
    [
        '.ui-list-item::marker',
        'color',
        'var(--ui-list-marker-color)',
        'var(--text-muted)',
    ],
    [
        '.ui-list-item::marker',
        'font-weight',
        'var(--ui-list-marker-weight)',
        'inherit',
    ],
    // Item 4: Space 2xs
    ['.ui-stack--gap-2xs', 'gap', 'var(--ui-space-2xs)', '2px'],
    // Item 6: Header media
    ['.ui-header-body', 'gap', 'var(--ui-header-media-gap)', '12px'],
    // Item 7: Header eyebrow leading
    [
        '.ui-header-eyebrow',
        'line-height',
        'var(--ui-header-eyebrow-leading)',
        'inherit',
    ],
    // Item 8: Card gap, title size/weight/tracking, muted defaults, per-tone title colors
    ['.ui-card', 'gap', 'var(--ui-card-gap)', '14px'],
    [
        '.ui-card > .ui-card-head > .ui-heading',
        'font-size',
        'var(--ui-card-title-size)',
        '0.98rem',
    ],
    [
        '.ui-card > .ui-card-head > .ui-heading',
        'font-weight',
        'var(--ui-card-title-weight)',
        '650',
    ],
    [
        '.ui-card > .ui-card-head > .ui-heading',
        'letter-spacing',
        'var(--ui-card-title-tracking)',
        '-0.015em',
    ],
    [
        '.ui-card--muted > .ui-card-head > .ui-heading',
        'font-size',
        'var(--ui-card-muted-title-size)',
        '0.98rem',
    ],
    [
        '.ui-card--muted > .ui-card-head > .ui-heading',
        'font-weight',
        'var(--ui-card-muted-title-weight)',
        '650',
    ],
    [
        '.ui-card--accent > .ui-card-head > .ui-heading',
        'color',
        'var(--ui-card-accent-title)',
        'var(--text)',
    ],
    [
        '.ui-card--success > .ui-card-head > .ui-heading',
        'color',
        'var(--ui-card-success-title)',
        'var(--text)',
    ],
    [
        '.ui-card--warning > .ui-card-head > .ui-heading',
        'color',
        'var(--ui-card-warning-title)',
        'var(--text)',
    ],
    [
        '.ui-card--danger > .ui-card-head > .ui-heading',
        'color',
        'var(--ui-card-danger-title)',
        'var(--text)',
    ],
    [
        '.ui-card--violet > .ui-card-head > .ui-heading',
        'color',
        'var(--ui-card-violet-title)',
        'var(--text)',
    ],
    // Item 9: Notice neutral tone
    [
        '.ui-notice--neutral',
        'background',
        'var(--ui-notice-neutral-bg)',
        'var(--bg-surface)',
    ],
    [
        '.ui-notice--neutral',
        'border-color',
        'var(--ui-notice-neutral-border)',
        'var(--border)',
    ],
    [
        '.ui-notice--neutral .ui-notice-title',
        'color',
        'var(--ui-notice-neutral-title)',
        'var(--text)',
    ],
    [
        '.ui-notice--neutral .ui-notice-text',
        'color',
        'var(--ui-notice-neutral-text)',
        'var(--text-muted)',
    ],
    // Item 10: Disclosure marker="end"
    [
        '.ui-disclosure--marker-end > .ui-disclosure-summary::after',
        'content',
        'var(--ui-disclosure-marker)',
        'normal',
    ],
    [
        '.ui-disclosure--marker-end > .ui-disclosure-summary::after',
        'color',
        'var(--ui-disclosure-marker-end-color)',
        'var(--text-muted)',
    ],
    [
        '.ui-disclosure--marker-end[open] > .ui-disclosure-summary::after',
        'content',
        'var(--ui-disclosure-marker-open)',
        'normal',
    ],
    // Item 11: StatusDot per-tone weights and text colors
    [
        '.ui-status-dot--online',
        'font-weight',
        'var(--ui-status-dot-online-text-weight)',
        'inherit',
    ],
    [
        '.ui-status-dot--offline',
        'font-weight',
        'var(--ui-status-dot-offline-text-weight)',
        'inherit',
    ],
    [
        '.ui-status-dot--warning',
        'font-weight',
        'var(--ui-status-dot-warning-text-weight)',
        'inherit',
    ],
    [
        '.ui-status-dot--danger',
        'font-weight',
        'var(--ui-status-dot-danger-text-weight)',
        'inherit',
    ],
    [
        '.ui-status-dot--offline',
        'color',
        'var(--ui-status-dot-offline-text)',
        'var(--text-muted)',
    ],
    [
        '.ui-status-dot--warning',
        'color',
        'var(--ui-status-dot-warning-text)',
        'var(--text-muted)',
    ],
    [
        '.ui-status-dot--danger',
        'color',
        'var(--ui-status-dot-danger-text)',
        'var(--text-muted)',
    ],
    // Item 12: Badge centering, min-size, font, solid tones
    ['.ui-badge', 'justify-content', 'center', 'center'],
    ['.ui-badge', 'min-width', 'var(--ui-badge-min-size)', 'auto'],
    ['.ui-badge', 'min-height', 'var(--ui-badge-min-size)', 'auto'],
    ['.ui-badge', 'font-family', 'var(--ui-badge-font)', 'inherit'],
    [
        '.ui-badge--neutral.ui-badge--solid',
        'background',
        'var(--ui-badge-neutral-solid-bg)',
        'var(--text)',
    ],
    [
        '.ui-badge--neutral.ui-badge--solid',
        'color',
        'var(--ui-badge-neutral-solid-text)',
        'var(--bg)',
    ],
    [
        '.ui-badge--info.ui-badge--solid',
        'background',
        'var(--ui-badge-info-solid-bg)',
        'var(--accent)',
    ],
    [
        '.ui-badge--info.ui-badge--solid',
        'color',
        'var(--ui-badge-info-solid-text)',
        'var(--bg)',
    ],
    [
        '.ui-badge--success.ui-badge--solid',
        'background',
        'var(--ui-badge-success-solid-bg)',
        'var(--success)',
    ],
    [
        '.ui-badge--success.ui-badge--solid',
        'color',
        'var(--ui-badge-success-solid-text)',
        'var(--bg)',
    ],
    [
        '.ui-badge--warning.ui-badge--solid',
        'background',
        'var(--ui-badge-warning-solid-bg)',
        'var(--warning)',
    ],
    [
        '.ui-badge--warning.ui-badge--solid',
        'color',
        'var(--ui-badge-warning-solid-text)',
        'var(--bg)',
    ],
    [
        '.ui-badge--danger.ui-badge--solid',
        'background',
        'var(--ui-badge-danger-solid-bg)',
        'var(--danger)',
    ],
    [
        '.ui-badge--danger.ui-badge--solid',
        'color',
        'var(--ui-badge-danger-solid-text)',
        'var(--bg)',
    ],
    [
        '.ui-badge--violet.ui-badge--solid',
        'background',
        'var(--ui-badge-violet-solid-bg)',
        'var(--violet)',
    ],
    [
        '.ui-badge--violet.ui-badge--solid',
        'color',
        'var(--ui-badge-violet-solid-text)',
        'var(--bg)',
    ],
    // Item 13: Small button tokens
    ['.ui-button--sm', 'font-size', 'var(--ui-button-sm-font-size)', '0.78rem'],
    ['.ui-button--sm', 'padding', 'var(--ui-button-sm-padding)', '5px 10px'],
    ['.ui-button--sm', 'font-weight', 'var(--ui-button-sm-font-weight)', '550'],
    [
        '.ui-button--sm.ui-button--primary,\n.ui-button--sm.ui-button--success',
        'font-weight',
        'var(--ui-button-sm-emphasis-font-weight)',
        '650',
    ],
    // Item 14: FormSubmit incomplete opacity
    [
        '.ui-form:invalid .ui-button[type="submit"]:not(:disabled)',
        'opacity',
        'var(--ui-form-submit-incomplete-opacity)',
        '1',
    ],
    // Item 16: FormCodeField box border and failed border
    [
        '.ui-code-field-box',
        'border-color',
        'var(--ui-code-field-box-border)',
        'var(--border-strong)',
    ],
    [
        '.ui-code-field--failed .ui-code-field-box',
        'border-color',
        'var(--ui-code-field-box-failed-border)',
        'var(--border-strong)',
    ],
    // Item 17: Field hint size and color
    ['.ui-field-hint', 'font-size', 'var(--ui-field-hint-size)', '0.78rem'],
    [
        '.ui-field-hint',
        'color',
        'var(--ui-field-hint-color)',
        'var(--text-muted)',
    ],
    // Item 18: Underline tabs gap and logical padding
    ['.ui-tabs--underline', 'gap', 'var(--ui-tabs-underline-gap)', '18px'],
    [
        '.ui-tabs--underline > .ui-tab',
        'padding-block',
        'var(--ui-tabs-underline-padding-block)',
        '8px',
    ],
    [
        '.ui-tabs--underline > .ui-tab',
        'padding-inline',
        'var(--ui-tabs-underline-padding-inline)',
        '2px',
    ],
    // Item 19: Segmented tabs active weight
    [
        '.ui-tabs--segmented > .ui-tab--active',
        'font-weight',
        'var(--ui-tabs-segmented-active-font-weight)',
        '550',
    ],
]

describe('#981 round-4 tokens keep defaults and are read by part CSS', () => {
    test.each(ROWS)('%s { %s } reads its token', (selector, property, now) => {
        expect({
            selector,
            property,
            value: declared(selector, property),
        }).toEqual({
            selector,
            property,
            value: now,
        })
    })

    test.each(ROWS)(
        '%s { %s } resolves to its default baseline',
        (selector, property, now, before) => {
            expect({ selector, property, value: resolved(now) }).toEqual({
                selector,
                property,
                value: resolved(before),
            })
        }
    )

    test('muted card title tokens delegate to --ui-card-title-*', () => {
        expect(tokenDefault('--ui-card-muted-title-size')).toBe(
            'var(--ui-card-title-size)'
        )
        expect(tokenDefault('--ui-card-muted-title-weight')).toBe(
            'var(--ui-card-title-weight)'
        )
    })

    test('FormCodeField failed border defaults to --ui-code-field-box-border and has no group-gap token', () => {
        expect(tokenDefault('--ui-code-field-box-failed-border')).toBe(
            'var(--ui-code-field-box-border)'
        )
        expect(tokenDefault('--ui-code-field-group-gap')).toBeUndefined()
    })
})

describe('#981 CSS structure invariants', () => {
    const cssOf = (name: string) =>
        SHEETS.find((s) => s.name === name)?.css ?? ''

    test('Disclosure marker="end" hides the native marker (including WebKit) and uses flex layout', () => {
        expect(
            declared(
                '.ui-disclosure--marker-end > .ui-disclosure-summary',
                'display'
            )
        ).toBe('flex')
        expect(
            declared(
                '.ui-disclosure--marker-end > .ui-disclosure-summary',
                'list-style'
            )
        ).toBe('none')
        expect(
            declared(
                '.ui-disclosure--marker-end > .ui-disclosure-summary::-webkit-details-marker',
                'display'
            )
        ).toBe('none')
    })

    test('FormCodeField :focus-within beats failed border, and 100cqi resolves against .ui-field:has(.ui-code-field)', () => {
        const fields = cssOf('fields.css')
        const failedAt = fields.indexOf(
            '.ui-code-field--failed .ui-code-field-box'
        )
        const focusAt = fields.indexOf(
            '.ui-code-field:focus-within .ui-code-field-box'
        )
        expect(failedAt).toBeGreaterThan(-1)
        expect(focusAt).toBeGreaterThan(failedAt)
        // .ui-field:has(.ui-code-field) is the inline-size container so an 8-box
        // wrapper setting `--ui-code-field-box-width: calc((100cqi - 7 * var(--ui-code-field-box-gap)) / 8)`
        // resolves 100cqi to the field width while keeping letter-spacing and padding aligned.
        expect(
            declared('.ui-field:has(.ui-code-field)', 'container-type')
        ).toBe('inline-size')
        expect(declared('.ui-code-field', 'container-type')).toBeUndefined()
        expect(declared('.ui-code-field-box', 'width')).toBe(
            'var(--ui-code-field-box-width)'
        )
        expect(declared('.ui-code-field-input', 'padding')).toBe(
            '0 0 0 calc((var(--ui-code-field-box-width) - 1ch) / 2)'
        )
        expect(declared('.ui-code-field-input', 'letter-spacing')).toBe(
            'calc(var(--ui-code-field-box-width) + var(--ui-code-field-box-gap) - 1ch)'
        )
    })

    test('FormSubmit incomplete opacity excludes :disabled so submitting stays at 0.45', () => {
        expect(declared('.ui-button:disabled', 'opacity')).toBe('0.45')
        expect(
            declared(
                '.ui-form:invalid .ui-button[type="submit"]:not(:disabled)',
                'opacity'
            )
        ).toBe('var(--ui-form-submit-incomplete-opacity)')
    })

    test('StickyBottomBar aligns lone center/right groups with auto margins and fill="full" expands groups cleanly', () => {
        expect(declared('.ui-bottom-bar-group--center', 'margin-inline')).toBe(
            'auto'
        )
        expect(
            declared('.ui-bottom-bar-group--right', 'margin-inline-start')
        ).toBe('auto')
        expect(
            declared(
                '.ui-bottom-bar-group--center + .ui-bottom-bar-group--right',
                'margin-inline-start'
            )
        ).toBe('0')
        expect(
            declared('.ui-bottom-bar--full > .ui-bottom-bar-group', 'flex')
        ).toBe('1 1 auto')
        expect(
            declared(
                '.ui-bottom-bar--full > .ui-bottom-bar-group',
                'margin-inline'
            )
        ).toBe('0')
    })

    test('LinkList narrows hover to links and clips/fills icon Images', () => {
        expect(
            declared('.ui-link-list-row:hover', 'background')
        ).toBeUndefined()
        expect(declared('a.ui-link-list-row:hover', 'background')).toBe(
            'var(--bg-muted)'
        )
        expect(declared('.ui-link-list-row .ui-nav-icon', 'overflow')).toBe(
            'hidden'
        )
        expect(
            declared(
                '.ui-link-list-row .ui-nav-icon > img,\n.ui-link-list-row .ui-nav-icon > .ui-image-frame',
                'width'
            )
        ).toBe('100%')
        expect(
            declared(
                '.ui-link-list-row .ui-nav-icon > img,\n.ui-link-list-row .ui-nav-icon > .ui-image-frame',
                'height'
            )
        ).toBe('100%')
        expect(
            declared(
                '.ui-link-list-row .ui-nav-icon > img,\n.ui-link-list-row .ui-nav-icon > .ui-image-frame',
                'object-fit'
            )
        ).toBe('cover')
        expect(
            declared(
                '.ui-link-list-row .ui-nav-icon > .ui-image-frame > .ui-image',
                'object-fit'
            )
        ).toBe('cover')
    })
})
