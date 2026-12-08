import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { checkApp } from '@alecsibilia/ui-kit/build'
import { describe, expect, it } from 'bun:test'

/**
 * The demo's theme file, `src/theme.css`: it overrides a kit token and adds
 * an app token, the document shell imports it after the kit's `/ui`, and
 * `ui-kit check` passes.
 */
const APP_DIR = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(join(APP_DIR, path), 'utf8')

describe('the demo theme', () => {
    it('src/theme.css overrides --accent and adds --app-brand, is imported by src/document.tsx after the kit /ui import, and ui-kit check passes', () => {
        const theme = read('src/theme.css')
        expect(theme).toMatch(/--accent\s*:/)
        expect(theme).toMatch(/--app-brand\s*:/)
        const document = read('src/document.tsx')
        const kitUi = document.indexOf("from '@alecsibilia/ui-kit/ui'")
        const themeImport = document.indexOf("import './theme.css'")
        expect(kitUi).toBeGreaterThan(-1)
        expect(themeImport).toBeGreaterThan(kitUi)
        expect(checkApp(APP_DIR)).toEqual([])
    })

    it('an app component has its own .component.css, imported by it, and ui-kit check passes', () => {
        const components = readdirSync(join(APP_DIR, 'src/components'))
        const sheets = components.filter((f) => f.endsWith('.component.css'))
        expect(sheets.length).toBeGreaterThanOrEqual(1)
        for (const sheet of sheets) {
            const tsx = sheet.replace(/\.css$/, '.tsx')
            expect(components).toContain(tsx)
            expect(read(`src/components/${tsx}`)).toContain(`./${sheet}`)
        }
        expect(checkApp(APP_DIR)).toEqual([])
    })
})
