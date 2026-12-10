import { describe, expect, test } from 'bun:test'

import { declared, resolved } from '../../../testing/css-rules.ts'

/**
 * #973: each new `--ui-<part>-*` token is read where the part had a fixed
 * value, and with every token left at its default the part reads the same
 * value as in alpha.14 (`resolved` swaps each `var(--token)` for its
 * default, dark scheme). Columns: selector, property, the declaration now,
 * and alpha.14's declaration.
 */
const ROWS: readonly (readonly [string, string, string, string])[] = [
    // Page and Section (#40, #4)
    [
        '.ui-page',
        'padding',
        'var(--ui-page-padding-top) var(--ui-page-padding-inline) var(--ui-page-padding-bottom)',
        '28px var(--ui-page-padding-inline) 96px',
    ],
    ['.ui-section', 'gap', 'var(--ui-section-gap)', '14px'],
    ['.ui-heading--2', 'font-size', 'var(--ui-heading-2-size)', '1.15rem'],
    ['.ui-heading--2', 'line-height', 'var(--ui-heading-2-leading)', '1.3'],
    ['.ui-heading--2', 'font-weight', 'var(--ui-heading-2-weight)', '650'],
    // Text (#1, #3)
    [
        '.ui-text--mono',
        'font-family',
        'var(--ui-text-mono-font)',
        'var(--font-mono)',
    ],
    ['.ui-text--strong', 'font-weight', 'var(--ui-text-strong-weight)', '600'],
    // Header (#5, #8)
    [
        '.ui-header-eyebrow',
        'letter-spacing',
        'var(--ui-header-eyebrow-tracking)',
        '0.08em',
    ],
    [
        '.ui-header-back',
        'color',
        'var(--ui-header-back-text)',
        'var(--text-muted)',
    ],
    [
        '.ui-header-back',
        'font-size',
        'var(--ui-header-back-font-size)',
        '0.85rem',
    ],
    [
        '.ui-header-back',
        'font-weight',
        'var(--ui-header-back-font-weight)',
        'inherit',
    ],
    ['.ui-header-back', 'min-height', 'var(--ui-header-back-height)', 'auto'],
    [
        '.ui-header-back',
        'padding-inline',
        'var(--ui-header-back-padding-inline)',
        '0',
    ],
    [
        '.ui-header-back',
        'background',
        'var(--ui-header-back-bg)',
        'transparent',
    ],
    [
        '.ui-header-back',
        'border',
        'var(--ui-header-back-border-width) solid var(--ui-header-back-border)',
        '0 solid transparent',
    ],
    ['.ui-header-back', 'border-radius', 'var(--ui-header-back-radius)', '0'],
    // Button (#9, #10)
    ['.ui-button', 'gap', 'var(--ui-button-gap)', '0'],
    [
        '.ui-button--danger',
        'background',
        'var(--ui-button-danger-bg)',
        'var(--danger-soft)',
    ],
    [
        '.ui-button--danger',
        'border-color',
        'var(--ui-button-danger-border)',
        'color-mix(in srgb, var(--danger) 40%, transparent)',
    ],
    // Card (#12, #14)
    ['.ui-card', 'padding', 'var(--ui-card-padding)', '18px 20px'],
    ['.ui-card', 'border-radius', 'var(--ui-card-radius)', 'var(--radius-lg)'],
    [
        '.ui-card',
        'border-bottom',
        'var(--ui-card-edge-width) solid var(--ui-card-edge-color)',
        '1px solid var(--border)',
    ],
    // Notice (#15)
    ['.ui-notice', 'padding', 'var(--ui-notice-padding)', '14px 16px'],
    [
        '.ui-notice',
        'border-radius',
        'var(--ui-notice-radius)',
        'var(--radius-md)',
    ],
    [
        '.ui-notice',
        'border',
        'var(--ui-notice-border-width) solid var(--border)',
        '1px solid var(--border)',
    ],
    [
        '.ui-notice--info',
        'background',
        'var(--ui-notice-info-bg)',
        'var(--accent-soft)',
    ],
    [
        '.ui-notice--info',
        'border-color',
        'var(--ui-notice-info-border)',
        'color-mix(in srgb, var(--accent) 35%, transparent)',
    ],
    [
        '.ui-notice--success',
        'background',
        'var(--ui-notice-success-bg)',
        'var(--success-soft)',
    ],
    [
        '.ui-notice--success',
        'border-color',
        'var(--ui-notice-success-border)',
        'color-mix(in srgb, var(--success) 35%, transparent)',
    ],
    [
        '.ui-notice--warning',
        'background',
        'var(--ui-notice-warning-bg)',
        'var(--warning-soft)',
    ],
    [
        '.ui-notice--warning',
        'border-color',
        'var(--ui-notice-warning-border)',
        'color-mix(in srgb, var(--warning) 35%, transparent)',
    ],
    [
        '.ui-notice--danger',
        'background',
        'var(--ui-notice-danger-bg)',
        'var(--danger-soft)',
    ],
    [
        '.ui-notice--danger',
        'border-color',
        'var(--ui-notice-danger-border)',
        'color-mix(in srgb, var(--danger) 40%, transparent)',
    ],
    [
        '.ui-notice--info .ui-notice-title',
        'color',
        'var(--ui-notice-info-title)',
        'var(--text)',
    ],
    [
        '.ui-notice--info .ui-notice-text',
        'color',
        'var(--ui-notice-info-text)',
        'var(--text-muted)',
    ],
    [
        '.ui-notice--danger .ui-notice-title',
        'color',
        'var(--ui-notice-danger-title)',
        'var(--text)',
    ],
    [
        '.ui-notice--danger .ui-notice-text',
        'color',
        'var(--ui-notice-danger-text)',
        'var(--text-muted)',
    ],
    // Disclosure (#18)
    [
        '.ui-disclosure',
        'background',
        'var(--ui-disclosure-bg)',
        'var(--bg-surface)',
    ],
    [
        '.ui-disclosure',
        'border',
        'var(--ui-disclosure-border-width) solid var(--ui-disclosure-border)',
        '1px solid var(--border)',
    ],
    [
        '.ui-disclosure',
        'border-radius',
        'var(--ui-disclosure-radius)',
        'var(--radius-sm)',
    ],
    [
        '.ui-disclosure-summary',
        'padding',
        'var(--ui-disclosure-padding-block) var(--ui-disclosure-padding-inline)',
        '8px 12px',
    ],
    [
        '.ui-disclosure-summary',
        'font-size',
        'var(--ui-disclosure-summary-size)',
        '1em',
    ],
    [
        '.ui-disclosure-summary',
        'font-weight',
        'var(--ui-disclosure-summary-weight)',
        '600',
    ],
    [
        '.ui-disclosure-body',
        'padding',
        '0 var(--ui-disclosure-padding-inline) var(--ui-disclosure-padding-inline)',
        '0 12px 12px',
    ],
    [
        '.ui-disclosure-summary::marker',
        'content',
        'var(--ui-disclosure-marker)',
        'normal',
    ],
    [
        '.ui-disclosure[open] > .ui-disclosure-summary::marker',
        'content',
        'var(--ui-disclosure-marker-open)',
        'normal',
    ],
    // Field label and inputs (#19)
    ['.ui-field-label', 'font-size', 'var(--ui-field-label-size)', '0.78rem'],
    ['.ui-field-label', 'font-weight', 'var(--ui-field-label-weight)', '600'],
    [
        '.ui-field-label',
        'color',
        'var(--ui-field-label-color)',
        'var(--text-muted)',
    ],
    [
        '.ui-field-label',
        'text-transform',
        'var(--ui-field-label-transform)',
        'uppercase',
    ],
    [
        '.ui-field-label',
        'letter-spacing',
        'var(--ui-field-label-tracking)',
        '0.04em',
    ],
    ['.ui-input', 'padding', '8px var(--ui-input-padding-inline)', '8px 11px'],
    [
        '.ui-input',
        'border',
        'var(--ui-input-border-width) solid var(--ui-input-border-color)',
        'var(--ui-input-border-width) solid var(--border-strong)',
    ],
    [
        '.ui-textarea',
        'padding',
        '9px var(--ui-input-padding-inline)',
        '9px 11px',
    ],
    [
        '.ui-textarea',
        'border',
        'var(--ui-input-border-width) solid var(--ui-input-border-color)',
        'var(--ui-input-border-width) solid var(--border-strong)',
    ],
    // FormCodeField (#21)
    [
        '.ui-code-field',
        'font-family',
        'var(--ui-code-field-font)',
        'var(--font-mono)',
    ],
    [
        '.ui-code-field',
        'font-size',
        'var(--ui-code-field-font-size)',
        '1.25rem',
    ],
    ['.ui-code-field-box', 'width', 'var(--ui-code-field-box-width)', '2.6ch'],
    [
        '.ui-code-field-box',
        'height',
        'var(--ui-code-field-box-height)',
        '2.4em',
    ],
    [
        '.ui-code-field-box',
        'border-radius',
        'var(--ui-code-field-box-radius)',
        'var(--ui-input-radius)',
    ],
    [
        '.ui-code-field-box',
        'background',
        'var(--ui-code-field-box-bg)',
        'var(--bg-input)',
    ],
    [
        '.ui-code-field-box',
        'border-color',
        'var(--ui-code-field-box-border)',
        'var(--border-strong)',
    ],
    // ChoiceTiles (#24)
    [
        '.ui-choice-tile',
        'padding',
        'var(--ui-choice-tile-padding)',
        '12px 10px',
    ],
    [
        '.ui-choice-tile',
        'border',
        'var(--ui-choice-tile-border-width) solid var(--border)',
        'var(--ui-input-border-width) solid var(--border)',
    ],
    [
        '.ui-choice-tile',
        'border-bottom-width',
        'var(--ui-choice-tile-edge-width)',
        'var(--ui-input-border-width)',
    ],
    [
        '.ui-choice-tile',
        'border-radius',
        'var(--ui-choice-tile-radius)',
        'var(--radius-md)',
    ],
    [
        '.ui-choice-tile',
        'min-height',
        'var(--ui-choice-tile-min-height)',
        'auto',
    ],
    [
        '.ui-choice-tile-label',
        'font-size',
        'var(--ui-choice-tile-label-size)',
        '0.9rem',
    ],
    [
        '.ui-choice-tile-label',
        'font-weight',
        'var(--ui-choice-tile-label-weight)',
        '650',
    ],
    [
        '.ui-choice-tile:has(.ui-choice-tile-input:checked)',
        'border-color',
        'var(--ui-choice-tile-checked-border)',
        'var(--accent)',
    ],
    [
        '.ui-choice-tile:has(.ui-choice-tile-input:checked)',
        'background',
        'var(--ui-choice-tile-checked-bg)',
        'var(--accent-soft)',
    ],
    [
        '.ui-choice-tile:has(.ui-choice-tile-input:checked)',
        'border-width',
        'var(--ui-choice-tile-checked-border-width)',
        'var(--ui-input-border-width)',
    ],
    [
        '.ui-choice-tile:has(.ui-choice-tile-input:checked)',
        'border-bottom-width',
        'var(--ui-choice-tile-checked-edge-width)',
        'var(--ui-input-border-width)',
    ],
    [
        '.ui-choice-tile:has(.ui-choice-tile-input:checked)::after',
        'border-color',
        'var(--ui-choice-tile-check-color)',
        'transparent',
    ],
    // Tabs (#29, #30)
    ['.ui-tabs--segmented', 'width', 'var(--ui-tabs-segmented-width)', 'auto'],
    [
        '.ui-tabs--segmented > .ui-tab',
        'font-size',
        'var(--ui-tabs-segmented-font-size)',
        '0.85rem',
    ],
    [
        '.ui-tabs--segmented > .ui-tab',
        'font-weight',
        'var(--ui-tabs-segmented-font-weight)',
        '550',
    ],
    [
        '.ui-tabs--segmented > .ui-tab--active',
        'box-shadow',
        'var(--ui-tabs-segmented-shadow)',
        'none',
    ],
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
    [
        '.ui-tabs--underline > .ui-tab',
        'font-size',
        'var(--ui-tabs-underline-font-size)',
        '0.85rem',
    ],
    [
        '.ui-tabs--underline > .ui-tab',
        'font-weight',
        'var(--ui-tabs-underline-inactive-weight)',
        '550',
    ],
    [
        '.ui-tabs--underline > .ui-tab--active',
        'color',
        'var(--ui-tabs-underline-active-text)',
        'var(--ui-tabs-underline-color)',
    ],
    // LinkList (#32)
    ['.ui-link-list-row', 'gap', 'var(--ui-link-list-row-gap)', '12px'],
    [
        '.ui-link-list-row',
        'padding',
        '8px var(--ui-link-list-row-padding-inline)',
        '8px 14px',
    ],
    [
        '.ui-link-list-label',
        'font-size',
        'var(--ui-link-list-label-size)',
        '1em',
    ],
    [
        '.ui-link-list-label',
        'font-weight',
        'var(--ui-link-list-label-weight)',
        '600',
    ],
    [
        '.ui-link-list-hint',
        'font-size',
        'var(--ui-link-list-hint-size)',
        '0.82rem',
    ],
    // Badge (#34)
    ['.ui-badge', 'font-size', 'var(--ui-badge-font-size)', '0.74rem'],
    ['.ui-badge', 'font-weight', 'var(--ui-badge-font-weight)', '600'],
    ['.ui-badge', 'padding', 'var(--ui-badge-padding)', '3px 9px'],
    // StatusDot (#35)
    [
        '.ui-status-dot',
        'font-weight',
        'var(--ui-status-dot-text-weight)',
        'inherit',
    ],
    [
        '.ui-status-dot--online',
        'color',
        'var(--ui-status-dot-online-text)',
        'var(--text-muted)',
    ],
    // Link (#36)
    ['.ui-link', 'color', 'var(--ui-link-color)', 'var(--accent)'],
    ['.ui-link', 'font-weight', 'var(--ui-link-weight)', 'inherit'],
    ['.ui-link', 'font-size', 'var(--ui-link-size)', '1em'],
    ['.ui-link', 'text-decoration', 'var(--ui-link-decoration)', 'underline'],
    // Avatar, NavBar, Popover (#37, #38, #39)
    ['.ui-avatar--sm', 'font-size', 'var(--ui-avatar-font-size-sm)', '0.85rem'],
    ['.ui-avatar--md', 'font-size', 'var(--ui-avatar-font-size-md)', '1rem'],
    ['.ui-avatar--lg', 'font-size', 'var(--ui-avatar-font-size-lg)', '1.5rem'],
    ['.ui-avatar--xl', 'font-size', 'var(--ui-avatar-font-size-xl)', '2.25rem'],
    [
        '.ui-navbar',
        'padding',
        'var(--ui-navbar-padding-block) var(--ui-navbar-padding-inline)',
        '12px 18px',
    ],
    [
        '.ui-popover-trigger--icon',
        'font-size',
        'var(--ui-popover-trigger-size)',
        '1.1rem',
    ],
    [
        '.ui-popover-trigger--icon',
        'background',
        'var(--ui-popover-trigger-bg)',
        'var(--ui-button-default-bg)',
    ],
    [
        '.ui-popover-trigger--icon',
        'border-color',
        'var(--ui-popover-trigger-border)',
        'var(--ui-button-default-border)',
    ],
    // StickyBottomBar (#41)
    ['.ui-bottom-bar', 'bottom', 'var(--ui-bottom-bar-offset)', '12px'],
    ['.ui-bottom-bar', 'padding', 'var(--ui-bottom-bar-padding)', '10px 16px'],
    [
        '.ui-bottom-bar',
        'background',
        'var(--ui-bottom-bar-bg)',
        'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
    ],
    [
        '.ui-bottom-bar',
        'border',
        '1px solid var(--ui-bottom-bar-border)',
        '1px solid var(--border-strong)',
    ],
    [
        '.ui-bottom-bar',
        'border-radius',
        'var(--ui-bottom-bar-radius)',
        'var(--radius-lg)',
    ],
    [
        '.ui-bottom-bar',
        'box-shadow',
        'var(--ui-bottom-bar-shadow)',
        '0 12px 32px color-mix(in srgb, black 45%, transparent)',
    ],
    // BarChart (#43)
    ['.ui-bar-list', 'gap', 'var(--ui-bar-row-gap)', '10px'],
    ['.ui-bar-row', 'font-size', 'var(--ui-bar-text-size)', '0.83rem'],
    ['.ui-bar-track', 'border-radius', 'var(--ui-bar-fill-radius)', '999px'],
    [
        '.ui-bar-value',
        'font-family',
        'var(--ui-bar-value-font)',
        'var(--font-mono)',
    ],
    [
        '.ui-bar-value',
        'color',
        'var(--ui-bar-value-color)',
        'var(--text-muted)',
    ],
]

describe("#973 part tokens keep alpha.14's look at their defaults", () => {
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
        "%s { %s } resolves to alpha.14's value",
        (selector, property, now, before) => {
            expect({ selector, property, value: resolved(now) }).toEqual({
                selector,
                property,
                value: resolved(before),
            })
        }
    )
})

describe('#973 SegmentedControl variant track', () => {
    test.each([
        [
            '.ui-segmented--track > .ui-segmented-track',
            'background',
            'var(--ui-segmented-track-bg)',
        ],
        [
            '.ui-segmented--track > .ui-segmented-track',
            'padding',
            'var(--ui-segmented-track-padding)',
        ],
        [
            '.ui-segmented-track > .ui-segmented-option',
            'border-radius',
            'var(--ui-segmented-thumb-radius)',
        ],
        [
            '.ui-segmented-track > .ui-segmented-option:has(input:checked)',
            'background',
            'var(--ui-segmented-thumb-bg)',
        ],
        // The thumb shows the choice, so the radio's own dot is hidden; it
        // stays in the page, focusable, and the focus ring still draws.
        ['.ui-segmented-track > .ui-segmented-option > input', 'opacity', '0'],
        [
            '.ui-segmented-track > .ui-segmented-option > input',
            'position',
            'absolute',
        ],
    ])('%s { %s: %s }', (selector, property, value) => {
        expect(declared(selector, property)).toBe(value)
    })
})

describe("#973 addendum (heartgold-plus #1216): tokens keep alpha.14's look", () => {
    test.each([
        [
            '.ui-page',
            'padding',
            'var(--ui-page-padding-top) var(--ui-page-padding-inline) var(--ui-page-padding-bottom)',
            '28px var(--ui-page-padding-inline) 96px',
        ],
        ['.ui-header-main', 'gap', 'var(--ui-header-gap)', '6px'],
        [
            '.ui-button--lg',
            'font-size',
            'var(--ui-button-lg-font-size)',
            '1.06rem',
        ],
        [
            '.ui-button--lg',
            'padding',
            'var(--ui-button-lg-padding-block) 20px',
            '12px 20px',
        ],
        [
            '.ui-code-field-boxes',
            'gap',
            'var(--ui-code-field-box-gap)',
            '0.8ch',
        ],
        [
            '.ui-code-field-box',
            'border-width',
            'var(--ui-code-field-box-border-width) var(--ui-code-field-box-border-width) var(--ui-code-field-box-edge-width)',
            'var(--ui-input-border-width) var(--ui-input-border-width) var(--ui-input-border-width)',
        ],
        ['.ui-field-error', 'color', 'var(--ui-field-error-color)', '#fca5a5'],
    ])(
        '%s { %s } reads its token, same value',
        (selector, property, now, before) => {
            expect(declared(selector, property)).toBe(now)
            expect(resolved(now)).toBe(resolved(before))
        }
    )

    test('the input keeps one pitch with any box gap', () => {
        expect(declared('.ui-code-field-input', 'letter-spacing')).toBe(
            'calc(var(--ui-code-field-box-width) + var(--ui-code-field-box-gap) - 1ch)'
        )
    })
})

describe('scrollbars: one token hides them on the page and every kit scroller', () => {
    test.each([
        ['html', 'var(--ui-scrollbar-width)', 'auto'],
        ['.ui-table-wrap', 'var(--ui-scrollbar-width)', 'auto'],
        ['.ui-codelog', 'var(--ui-scrollbar-width)', 'auto'],
        ['.ui-codeblock-pre', 'var(--ui-scrollbar-width)', 'auto'],
        // A tab strip keeps its thin bar until the app sets the strip token.
        ['.ui-tabs--scroll', 'var(--ui-scrollbar-strip-width)', 'thin'],
    ])(
        '%s { scrollbar-width: %s } (%s by default)',
        (selector, now, before) => {
            expect(declared(selector, 'scrollbar-width')).toBe(now)
            expect(resolved(now)).toBe(before)
        }
    )
})
