import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { checkApp, migrationNameProblems } from './check.ts'

const fixture = (name: string) => join(import.meta.dir, 'fixtures', name)

/**
 * `ui-kit check` over two small layer-first apps: `clean-app` passes,
 * `broken-app` breaks each rule once. (Replaces the spike's `dumb-jsx` and
 * `model-imports` tests: the JSX rules are the oxlint plugin's now.)
 */
describe('checkApp', () => {
    it('passes an app whose browser code reaches no Effect: type-only imports, the server/functions stop, dynamic import() and server folders are fine', () => {
        expect(checkApp(fixture('clean-app'))).toEqual([])
    })

    it('finds Effect or a server-only kit subpath reachable from a browser folder, directly or through a helper', () => {
        const problems = checkApp(fixture('broken-app')).filter((p) =>
            p.startsWith('browser code')
        )
        expect(problems.toSorted()).toEqual([
            'browser code reaches server-only @alecsibilia/ui-kit/server: src/islands/chart.ts -> @alecsibilia/ui-kit/server',
            'browser code reaches server-only effect: src/lib/helper.ts -> effect',
            'browser code reaches server-only effect: src/views/panel.tsx -> src/lib/helper.ts -> effect',
        ])
    })

    it('finds a model reaching Solid (through a helper), a .tsx file, or a kit subpath other than /logic and /live', () => {
        const problems = checkApp(fixture('broken-app')).filter((p) =>
            p.startsWith('model')
        )
        expect(problems.toSorted()).toEqual([
            'model reaches impure @alecsibilia/ui-kit/view: src/models/kit.model.ts -> @alecsibilia/ui-kit/view',
            'model reaches impure solid-js: src/models/solid.model.ts -> src/lib/signals.ts -> solid-js',
            'model reaches impure src/views/widget.tsx: src/models/view.model.ts -> src/views/widget.tsx',
        ])
    })
})

describe('checkApp: the security table', () => {
    it('treats src/security.ts as a root table of browser code: reaching Effect from it is reported', () => {
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-check-security-'))
        try {
            mkdirSync(join(appDir, 'src'), { recursive: true })
            writeFileSync(
                join(appDir, 'src/security.ts'),
                "import { Effect } from 'effect'\nexport const security = { effect: Effect }\n"
            )
            expect(
                checkApp(appDir).filter((p) => p.startsWith('browser code'))
            ).toEqual([
                'browser code reaches server-only effect: src/security.ts -> effect',
            ])
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    })

    /** The wiring problems of a scratch app made of `files` (path → source). */
    function wiringProblems(files: Record<string, string>): string[] {
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-check-wiring-'))
        try {
            for (const [path, source] of Object.entries(files)) {
                mkdirSync(join(appDir, path, '..'), { recursive: true })
                writeFileSync(join(appDir, path), source)
            }
            return checkApp(appDir).filter((p) =>
                p.startsWith('src/security.ts is not imported')
            )
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    }

    const securityTable =
        "import { defineSecurity } from '@alecsibilia/ui-kit/logic'\nexport const security = defineSecurity({ cspHosts: { img: ['https://wow.zamimg.com'] } })\n"

    it('reports a src/security.ts that no file under worker/ imports, since SSR pages would keep the kit defaults', () => {
        expect(
            wiringProblems({
                'src/security.ts': securityTable,
                'worker/index.ts':
                    "import { defineServerApp } from '@alecsibilia/ui-kit/server'\nexport default defineServerApp({})\n",
            })
        ).toEqual([
            'src/security.ts is not imported by the Worker: pass it as defineServerApp({ security }) in worker/, or SSR pages keep the kit default CSP while prerendered pages use src/security.ts.',
        ])
    })

    it('does not report a src/security.ts the Worker reaches through another worker/ file, or an app with no src/security.ts', () => {
        expect(
            wiringProblems({
                'src/security.ts': securityTable,
                'worker/index.ts':
                    "import { app } from './server-app.ts'\nexport default app\n",
                'worker/server-app.ts':
                    "import { defineServerApp } from '@alecsibilia/ui-kit/server'\nimport { security } from '../src/security.ts'\nexport const app = defineServerApp({ security })\n",
            })
        ).toEqual([])
        expect(
            wiringProblems({
                'worker/index.ts':
                    "import { defineServerApp } from '@alecsibilia/ui-kit/server'\nexport default defineServerApp({})\n",
            })
        ).toEqual([])
    })
})

describe('checkApp: Image hosts', () => {
    const view = [
        "import { Image } from '@alecsibilia/ui-kit/ui'",
        'export function ArtView() {',
        '    return <Image src="https://cdn.example.com/art.png" alt="Art" width={8} height={8} />',
        '}',
        '',
    ].join('\n')

    async function imageProblems(security: string): Promise<string[]> {
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-check-image-'))
        try {
            mkdirSync(join(appDir, 'src/views'), { recursive: true })
            writeFileSync(join(appDir, 'src/security.ts'), security)
            writeFileSync(join(appDir, 'src/views/art.view.tsx'), view)
            return (await checkApp(appDir)).filter((p) =>
                p.startsWith('Image src')
            )
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    }

    it('fails an Image whose src literal is on a host that is not in the img hosts', async () => {
        expect(await imageProblems('export const security = {}\n')).toEqual([
            `Image src "https://cdn.example.com/art.png" is on a host that isn't in the app's img hosts (src/security.ts).`,
        ])
        expect(
            await imageProblems(
                "export const security = { cspHosts: { img: ['https://cdn.example.com'] } }\n"
            )
        ).toEqual([])
    })
})

describe('checkApp: src/theme.css', () => {
    it('reports the themeProblems message for a src/theme.css holding a class rule', () => {
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-check-theme-'))
        try {
            mkdirSync(join(appDir, 'src'), { recursive: true })
            writeFileSync(
                join(appDir, 'src/theme.css'),
                '.card { color: red }\n'
            )
            expect(checkApp(appDir)).toContain(
                'src/theme.css may hold only custom properties, @font-face and @import; found ".card".'
            )
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    })
})

describe('checkApp: component stylesheets', () => {
    it('reports the componentCssProblems message for a .component.css with a named color', () => {
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-check-component-'))
        try {
            mkdirSync(join(appDir, 'src/components'), { recursive: true })
            writeFileSync(
                join(appDir, 'src/components/card.component.css'),
                '.card { color: red }\n'
            )
            expect(checkApp(appDir)).toContain(
                'src/components/card.component.css sets color to "red"; use var() of a theme token.'
            )
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    })
})

describe('migration names', () => {
    it('flags camelCase tables and columns (CREATE TABLE and ADD COLUMN), not constraints or comments', () => {
        expect(
            checkApp(fixture('broken-app')).filter((p) =>
                p.startsWith('migrations/')
            )
        ).toEqual([
            'migrations/0001-items.sql: table "planItems" is not snake_case',
            'migrations/0001-items.sql: column "planItems.itemId" is not snake_case',
            'migrations/0001-items.sql: column "planItems.savedAt" is not snake_case',
        ])
        expect(
            migrationNameProblems(
                '-- userId\nCREATE TABLE IF NOT EXISTS users (\n  user_id TEXT,\n  UNIQUE (user_id),\n  CONSTRAINT x CHECK (1)\n);'
            )
        ).toEqual([])
    })
})
