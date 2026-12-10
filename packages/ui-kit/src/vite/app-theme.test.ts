import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'bun:test'

import { withAppTheme } from './app-theme.ts'

const kitStyles = fileURLToPath(new URL('../ui/styles.css', import.meta.url))
const theme = '/apps/demo/src/theme.css'

describe('withAppTheme (#975)', () => {
    it("imports the app's theme last in the kit's styles.css", () => {
        const code = "@import './styles/tokens.css';"
        const out = withAppTheme({ id: kitStyles, code, theme })
        expect(out).toBe(`${code}\n@import "${theme}";\n`)
    })

    it('ignores a query on the id', () => {
        expect(
            withAppTheme({ id: `${kitStyles}?direct`, code: '', theme })
        ).toContain(`@import "${theme}";`)
    })

    it('leaves every other module alone', () => {
        const id = '/apps/demo/src/components/card.component.css'
        expect(withAppTheme({ id, code: '', theme })).toBeUndefined()
    })
})
