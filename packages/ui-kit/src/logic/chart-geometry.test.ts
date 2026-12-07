import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'bun:test'

import * as logic from './index.ts'

const bandScale = logic.bandScale
const linePath = logic.linePath
const linearScale = logic.linearScale
const niceTicks = logic.niceTicks
const polarPoint = logic.polarPoint
const polygonPath = logic.polygonPath
const stackMarks = logic.stackMarks

describe('chart geometry helpers', () => {
    it('exports every helper from /logic', () => {
        for (const name of [
            'linearScale',
            'bandScale',
            'niceTicks',
            'stackMarks',
            'linePath',
            'polarPoint',
            'polygonPath',
        ]) {
            const value = (logic as Record<string, unknown>)[name]
            expect(typeof value).toBe('function')
        }
    })

    it('linearScale maps 50 in [0, 100] to 100 in [0, 200]', () => {
        const scale = linearScale({ domain: [0, 100], range: [0, 200] })
        expect(scale(50)).toBe(100)
        expect(scale(0)).toBe(0)
        expect(scale(100)).toBe(200)
    })

    it('bandScale splits the range into equal bands by id', () => {
        const scale = bandScale({
            domain: ['a', 'b'],
            range: [0, 100],
            padding: 0,
        })
        expect(scale.bandwidth).toBe(50)
        expect(scale.start('a')).toBe(0)
        expect(scale.start('b')).toBe(50)
    })

    it('niceTicks returns ticks with id, position and formatted label', () => {
        const ticks = niceTicks({ domain: [0, 2000], count: 5 })
        expect(ticks.length).toBeGreaterThan(1)
        expect(ticks[0]!.at).toBe(0)
        expect(ticks[ticks.length - 1]!.at).toBe(2000)
        expect(new Set(ticks.map((t) => t.id)).size).toBe(ticks.length)
        for (const tick of ticks) {
            expect(typeof tick.id).toBe('string')
            expect(typeof tick.at).toBe('number')
            expect(typeof tick.label).toBe('string')
        }
        expect(ticks.find((t) => t.at === 1000)?.label).toBe('1,000')
    })

    it('stackMarks returns stacked marks with stable ids', () => {
        const input = {
            rows: [
                { id: 'a', values: { s1: 2, s2: 3 } },
                { id: 'b', values: { s1: 5, s2: 0 } },
            ],
            series: ['s1', 's2'] as const,
            x: bandScale({ domain: ['a', 'b'], range: [0, 100], padding: 0 }),
            y: linearScale({ domain: [0, 10], range: [100, 0] }),
        }
        const marks = stackMarks(input)
        for (const mark of marks) {
            expect(typeof mark.id).toBe('string')
            expect(['s1', 's2']).toContain(mark.series)
            for (const key of ['x', 'y', 'width', 'height'] as const) {
                expect(typeof mark[key]).toBe('number')
            }
        }
        expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length)
        const first = marks.find((m) => m.series === 's1' && m.x === 0)!
        expect(first).toMatchObject({ x: 0, width: 50, height: 20, y: 80 })
        const second = marks.find((m) => m.series === 's2' && m.x === 0)!
        expect(second).toMatchObject({ height: 30, y: 50 })
        const again = stackMarks(input)
        expect(again.map((m) => m.id)).toEqual(marks.map((m) => m.id))
    })

    it('linePath returns an SVG d string rounded to the precision', () => {
        const d = linePath({
            points: [
                { x: 1.234, y: 5.678 },
                { x: 10.987, y: 20.123 },
            ],
            precision: 1,
        })
        expect(d).toMatch(/^M1\.2[ ,]5\.7L11[ ,]20\.1$/)
    })

    it('polarPoint and polygonPath give radar points and a closed path', () => {
        const center = { x: 50, y: 50 }
        const top = polarPoint({ center, radius: 40, angle: 0 })
        expect(top.x).toBeCloseTo(50, 5)
        expect(top.y).toBeCloseTo(10, 5)
        const right = polarPoint({ center, radius: 40, angle: Math.PI / 2 })
        expect(right.x).toBeCloseTo(90, 5)
        expect(right.y).toBeCloseTo(50, 5)
        const d = polygonPath({
            points: [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
                { x: 10, y: 10 },
            ],
            precision: 0,
        })
        expect(d.startsWith('M')).toBe(true)
        expect(d.trim().endsWith('Z')).toBe(true)
    })

    it('keeps the geometry source free of Solid and DOM', () => {
        const url = new URL('./chart-geometry.ts', import.meta.url)
        const source = readFileSync(url, 'utf8')
        expect(source).not.toMatch(/from ['"]solid-js/)
        expect(source).not.toMatch(/\b(document|window|HTMLElement)\b/)
    })
})
