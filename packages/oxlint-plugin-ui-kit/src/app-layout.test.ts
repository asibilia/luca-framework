import { describe, expect, it } from 'bun:test'

import { TABLES, locate } from './app-layout.js'

import { lintTempApp } from '../testing/oxlint-run.ts'

describe('app layout: root tables', () => {
    it('src/security.ts is a root table, so layer-placement accepts it', () => {
        expect(TABLES.has('security')).toBe(true)
        expect(locate('/app/src/security.ts')).toMatchObject({
            area: 'src',
            layer: 'table',
            name: 'security',
        })
    })
})

describe('app layout: src/theme.css', () => {
    const THEME = ':root { --app-brand: #fc0 }\n'

    it('layer-imports reports src/theme.css imported by a file other than src/document.tsx, and passes src/document.tsx', () => {
        const diagnostics = lintTempApp({
            files: {
                'src/theme.css': THEME,
                'src/views/card.tsx': [
                    "import '../theme.css'",
                    'export const card = 1',
                    '',
                ].join('\n'),
                'src/document.tsx': [
                    "import { DocumentShell } from '@alecsibilia/ui-kit/ui'",
                    "import './theme.css'",
                    'export const shell = DocumentShell',
                    '',
                ].join('\n'),
            },
            lint: { rules: { 'ui-kit/layer-imports': 'error' } },
        })
        const found = diagnostics
            .filter((d) => d.code === 'ui-kit(layer-imports)')
            .map((d) => `${d.filename}:${d.line} ${d.message}`)
        expect(found).toEqual([
            'src/views/card.tsx:1 `src/theme.css` is imported only by `src/document.tsx`.',
        ])
    })

    it('layer-imports reports a .component.css imported by a view, and passes its own .component.tsx', () => {
        const diagnostics = lintTempApp({
            files: {
                'src/components/card.component.css': '.card { margin: 0 }\n',
                'src/views/card.tsx': [
                    "import '../components/card.component.css'",
                    'export const card = 1',
                    '',
                ].join('\n'),
                'src/components/card.component.tsx': [
                    "import './card.component.css'",
                    'export const Card = 1',
                    '',
                ].join('\n'),
            },
            lint: { rules: { 'ui-kit/layer-imports': 'error' } },
        })
        const found = diagnostics
            .filter((d) => d.code === 'ui-kit(layer-imports)')
            .map((d) => `${d.filename}:${d.line} ${d.message}`)
        expect(found).toEqual([
            'src/views/card.tsx:1 `src/components/card.component.css` is imported only by `src/components/card.component.tsx`.',
        ])
    })

    it('layer-placement lists theme.css last among the allowed root files of src/', () => {
        const diagnostics = lintTempApp({
            files: { 'src/stray.ts': 'export const stray = 1\n' },
            lint: { rules: { 'ui-kit/layer-placement': 'error' } },
        })
        const messages = diagnostics
            .filter((d) => d.code === 'ui-kit(layer-placement)')
            .map((d) => d.message)
        expect(messages).toHaveLength(1)
        expect(messages[0]).toEndWith('env.d.ts, theme.css.')
    })
})
