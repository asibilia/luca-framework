import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { runViewProbe } from '../test/index.ts'
import {
    applyTheme,
    KIT_COMMAND_TAGS,
    themeOfCookieHeader,
    type ThemeChoice,
} from './index.ts'

describe('themeOfCookieHeader', () => {
    it('reads light or dark from the ui_theme cookie, and anything else, a malformed value or no header as undefined', () => {
        expect(themeOfCookieHeader('ui_theme=light')).toBe('light')
        expect(themeOfCookieHeader('a=1; ui_theme=dark')).toBe('dark')
        expect(themeOfCookieHeader('ui_theme=blue')).toBeUndefined()
        expect(themeOfCookieHeader('ui_theme=dark"')).toBeUndefined()
        expect(themeOfCookieHeader(null)).toBeUndefined()
    })
})

describe('applyTheme', () => {
    it('returns an ApplyTheme kit Command carrying the theme', () => {
        expect(applyTheme({ theme: 'dark' })).toEqual({
            _tag: 'ApplyTheme',
            theme: 'dark',
        })
        expect(KIT_COMMAND_TAGS.has('ApplyTheme')).toBe(true)
    })

    it('takes auto, and only a ThemeChoice', () => {
        const auto: ThemeChoice = 'auto'
        expect(applyTheme({ theme: auto })).toEqual({
            _tag: 'ApplyTheme',
            theme: 'auto',
        })
        // @ts-expect-error -- 'system' is not a ThemeChoice
        const wrong = applyTheme({ theme: 'system' })
        expect(wrong._tag).toBe('ApplyTheme')
    })

    it('running it sets data-theme on the html element, and auto removes it', () => {
        const out = runViewProbe({
            probe: join(
                import.meta.dir,
                '../../testing/view-probe/apply-theme.view.probe.ts'
            ),
        })
        expect(out).toEqual({
            afterDark: 'dark',
            afterLight: 'light',
            afterAuto: null,
        })
    })
})
