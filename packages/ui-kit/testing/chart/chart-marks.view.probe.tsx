/**
 * A view probe for `chart.test.ts`: mounts a chart whose marks come from a
 * signal, changes the data, and reports whether the same mark nodes were
 * kept (updated in place) or remounted.
 */
import { createSignal, flush } from 'solid-js'

import { ChartView, initialBars, type ChartState } from './chart-views.tsx'

import { renderView } from '../../src/test/view.ts'

const [bars, setBars] = createSignal<ChartState['bars']>(initialBars)

const state: ChartState = {
    get bars() {
        return bars()
    },
}

const view = renderView({ view: ChartView, state })

const rects = () => Array.from(document.querySelectorAll('rect'))
const before = rects()

setBars([
    { id: 'b:s12', x: 40, y: 10, width: 20, height: 80, series: 's12' },
    { id: 'a:s1', x: 10, y: 30, width: 20, height: 60, series: 's1' },
])
flush()

const after = rects()
const byId = (list: Element[], x: string) =>
    list.find((el) => el.getAttribute('x') === x)

console.log(
    JSON.stringify({
        count: after.length,
        sameFirst: byId(before, '10') === byId(after, '10'),
        sameSecond: byId(before, '40') === byId(after, '40'),
        updatedHeight: byId(after, '10')?.getAttribute('height'),
        styled: document.querySelectorAll('[style]').length,
        sent: view.sent.length,
    })
)
