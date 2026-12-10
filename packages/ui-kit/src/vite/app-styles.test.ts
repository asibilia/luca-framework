import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, describe, expect, it } from 'bun:test'

import { appStyleSheets, withAppStyles } from './app-styles.ts'

const kitStyles = fileURLToPath(new URL('../ui/styles.css', import.meta.url))
const theme = '/apps/demo/src/theme.css'
const card = '/apps/demo/src/components/card.component.css'

describe('withAppStyles (#975, #979)', () => {
    it("imports the app's sheets last in the kit's styles.css, in order", () => {
        const code = "@import './styles/tokens.css';"
        const out = withAppStyles({
            id: kitStyles,
            code,
            sheets: [card, theme],
        })
        expect(out).toBe(`${code}\n@import "${card}";\n@import "${theme}";\n`)
    })

    it('ignores a query on the id', () => {
        expect(
            withAppStyles({
                id: `${kitStyles}?direct`,
                code: '',
                sheets: [theme],
            })
        ).toContain(`@import "${theme}";`)
    })

    it('leaves every other module alone', () => {
        expect(
            withAppStyles({ id: card, code: '', sheets: [theme] })
        ).toBeUndefined()
    })

    it('leaves the kit styles alone when the app has no sheets', () => {
        expect(
            withAppStyles({ id: kitStyles, code: '', sheets: [] })
        ).toBeUndefined()
    })
})

describe('appStyleSheets (#979)', () => {
    const root = mkdtempSync(join(tmpdir(), 'app-styles-'))
    afterAll(() => rmSync(root, { recursive: true, force: true }))

    it("lists every app component's stylesheet, then the theme", () => {
        mkdirSync(join(root, 'src/components/nav'), { recursive: true })
        mkdirSync(join(root, 'src/pages'), { recursive: true })
        for (const file of [
            'src/theme.css',
            'src/components/zeta.component.css',
            'src/components/alpha.component.css',
            'src/components/nav/logo.component.css',
            'src/components/notes.css',
            'src/components/alpha.component.tsx',
            'src/pages/home.component.css',
        ])
            writeFileSync(join(root, file), '')
        expect(appStyleSheets(root)).toEqual([
            join(root, 'src/components/alpha.component.css'),
            join(root, 'src/components/nav/logo.component.css'),
            join(root, 'src/components/zeta.component.css'),
            join(root, 'src/theme.css'),
        ])
    })

    it('is empty for an app with no theme and no components', () => {
        const bare = mkdtempSync(join(tmpdir(), 'app-styles-bare-'))
        try {
            expect(appStyleSheets(bare)).toEqual([])
        } finally {
            rmSync(bare, { recursive: true, force: true })
        }
    })
})
