import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the
// kit's own preload before importing them. The chart modules load inside
// each test, so every test registers by name before they exist.
await import('../../test/solid-preload.ts')

const KIT_DIR = join(import.meta.dir, '../../..')
const read = (path: string) => readFileSync(join(KIT_DIR, path), 'utf8')

async function chart() {
    const { ChartView, initialBars } =
        await import('../../../testing/chart/chart-views.tsx')
    return renderHtml({ view: ChartView, state: { bars: initialBars } })
}

describe('the /ui/chart subpath', () => {
    test('exports the chart parts', async () => {
        const parts: Record<string, unknown> = await import('./index.ts')
        const names = ['ChartFrame', 'ChartAxis', 'ChartBars', 'ChartLine']
        for (const name of [...names, 'ChartRule']) {
            expect(typeof parts[name]).toBe('function')
        }
        const manifest = JSON.parse(read('package.json')) as {
            exports: Record<string, unknown>
        }
        expect(Object.keys(manifest.exports)).toContain('./ui/chart')
    })

    test('the main /ui entry carries none of the chart code', async () => {
        const ui = await import('../index.ts')
        const names = Object.keys(ui)
        expect(names.filter((k) => k.startsWith('Chart'))).toEqual([])
        expect(read('src/ui/index.ts')).not.toMatch(/chart\/|ChartFrame/)
        // The new subpath must exist for this to mean anything.
        expect(read('package.json')).toContain('"./ui/chart"')
    })
})

describe('chart marks', () => {
    test('a data change keeps the same mark nodes and updates their attributes', () => {
        const out = runViewProbe({
            probe: join(KIT_DIR, 'testing/chart/chart-marks.view.probe.tsx'),
        }) as {
            count: number
            sameFirst: boolean
            sameSecond: boolean
            updatedHeight: string
        }
        expect(out.count).toBe(2)
        expect(out.sameFirst).toBe(true)
        expect(out.sameSecond).toBe(true)
        expect(out.updatedHeight).toBe('60')
    })
})

describe('chart series colors', () => {
    test('the token stylesheet defaults --ui-chart-1 to --ui-chart-12', () => {
        const tokens = read('src/ui/styles/tokens.css')
        for (let n = 1; n <= 12; n += 1) {
            expect(tokens).toMatch(new RegExp(`--ui-chart-${n}\\s*:`))
        }
    })

    test('the series slots s1 to s12 are styled by the series tokens', async () => {
        const page = await chart()
        expect(page.html).toMatch(/<rect[^>]*class="[^"]*ui-chart-s1\b/)
        expect(page.html).toMatch(/<rect[^>]*class="[^"]*ui-chart-s12\b/)
        const css = [
            'src/ui/styles.css',
            'src/ui/styles/base.css',
            'src/ui/styles/components.css',
            'src/ui/styles/tokens.css',
        ]
            .map(read)
            .join('\n')
        for (let n = 1; n <= 12; n += 1) {
            expect(css).toMatch(
                new RegExp(
                    `\\.ui-chart-s${n}\\s*\\{\\s*--ui-chart-series:\\s*var\\(--ui-chart-${n}\\)`
                )
            )
        }
    })
})

describe('chart geometry attributes', () => {
    test('marks are set with SVG attributes, sized by viewBox, with no style attribute', async () => {
        const { html } = await chart()
        expect(html).toMatch(/viewBox="0 0 200 100"/)
        expect(html).toMatch(/<rect[^>]*\bx="10"/)
        expect(html).toMatch(/<rect[^>]*\bwidth="20"/)
        expect(html).toMatch(/<path[^>]*\bd="M10 90L60 20"/)
        expect(html).toMatch(/<line[^>]*\bx2="200"/)
        expect(html).not.toMatch(/\sstyle=/)
    })
})

describe('ChartFrame', () => {
    test('renders a figure named by its figcaption, with a named and described SVG', async () => {
        const page = await chart()
        expect(() => page.getByRole('figure', 'DPS by slot')).not.toThrow()
        expect(page.html).toMatch(/<figcaption[^>]*>[^<]*DPS by slot/)
        expect(() => page.getByRole('img', 'DPS by slot')).not.toThrow()
        expect(page.html).toContain('aria-describedby')
        expect(page.html).toContain(
            'Bars of damage per second for each gear slot.'
        )
    })

    test('puts the same numbers in a DataTable inside a details element', async () => {
        const { html } = await chart()
        const details = html.match(/<details[\s\S]*?<\/details>/)?.[0] ?? ''
        expect(details).toContain('<table')
        expect(details).toContain('Slot')
        expect(details).toContain('a:s1')
        expect(details).toContain('70')
    })
})

describe('BarChart', () => {
    const items = [
        { id: 'a', label: 'Haste', value: 50, unit: '%' },
        { id: 'b', label: 'Crit', value: 25 },
    ]

    async function bars() {
        const { BarChart } = await import('../index.ts')
        return renderHtml({
            view: (props: { state: typeof items }) =>
                BarChart({ items: props.state, max: 100 }),
            state: items,
        }).html
    }

    test('draws its bars as SVG rect elements with no style attribute', async () => {
        const html = await bars()
        expect(html.match(/<rect\b/g)?.length).toBeGreaterThanOrEqual(2)
        expect(html).not.toMatch(/\sstyle=/)
    })

    test('keeps its props: labels, values and units', async () => {
        const html = await bars()
        expect(html).toMatch(/<rect\b/)
        expect(html).toContain('Haste')
        expect(html).toContain('Crit')
        expect(html).toMatch(/50\s*(<!--[^>]*-->)?\s*%/)
    })
})

describe('the architecture guide', () => {
    test('states the chart rendering rule', () => {
        const guide = read('docs/ui-kit-architecture.md')
        expect(guide).toMatch(/chart/i)
        expect(guide).toContain("wake: 'visible'")
        expect(guide).toMatch(/zero[- ]JS/i)
        expect(guide).toMatch(/fallback/i)
        expect(guide).toContain('/ui/chart')
    })
})
