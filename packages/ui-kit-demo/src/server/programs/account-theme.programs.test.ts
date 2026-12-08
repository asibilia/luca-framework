import { describe, expect, it } from 'bun:test'

import { setThemeProgram } from './account-theme.programs.ts'

import { callProgram } from '../../../tests/support/fake-app-env.ts'

describe('theme switch: the ui_theme cookie', () => {
    it('dark sets the cookie for a year, and auto clears it', async () => {
        const dark = await callProgram(setThemeProgram({ theme: 'dark' }))
        expect(dark.result._tag).toBe('Ok')
        expect(dark.record.cookies).toEqual([
            'ui_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax',
        ])
        const auto = await callProgram(setThemeProgram({ theme: 'auto' }))
        expect(auto.result._tag).toBe('Ok')
        expect(auto.record.cookies).toEqual([
            'ui_theme=; Path=/; Max-Age=0; SameSite=Lax',
        ])
    })
})
