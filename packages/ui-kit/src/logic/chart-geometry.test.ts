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
        const scale = linearScale({ domain: [0, 2000], range: [100, 0] })
        const ticks = niceTicks({ domain: [0, 2000], scale, count: 5 })
        expect(ticks.length).toBeGreaterThan(1)
        expect(ticks[0]).toMatchObject({ value: 0, at: 100, label: '0' })
        expect(ticks[ticks.length - 1]).toMatchObject({ value: 2000, at: 0 })
        expect(new Set(ticks.map((t) => t.id)).size).toBe(ticks.length)
        for (const tick of ticks) {
            expect(typeof tick.id).toBe('string')
            expect(typeof tick.at).toBe('number')
            expect(typeof tick.label).toBe('string')
        }
        expect(ticks.find((t) => t.value === 1000)).toMatchObject({
            at: 50,
            label: '1,000',
        })
    })

    it('stackMarks returns stacked marks with stable ids', () => {
        const input = {
            rows: [
                { id: 'a', values: { fire: 2, frost: 3 } },
                { id: 'b', values: { fire: 5, frost: 0 } },
            ],
            series: [
                { key: 'fire', slot: 's1' },
                { key: 'frost', slot: 's2' },
            ] as const,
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
        expect(marks.map((m) => m.id)).toEqual([
            'a:fire',
            'a:frost',
            'b:fire',
            'b:frost',
        ])
        const first = marks.find((m) => m.id === 'a:fire')!
        expect(first).toMatchObject({
            x: 0,
            width: 50,
            height: 20,
            y: 80,
            series: 's1',
        })
        const second = marks.find((m) => m.id === 'a:frost')!
        expect(second).toMatchObject({ height: 30, y: 50, series: 's2' })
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
