import { describe, expect, it } from 'bun:test'

import {
    addTableEntry,
    editFeatures,
    findObjectLiteral,
    ISLAND_TABLE,
    readFeatures,
    removeTableEntries,
    ROUTE_TABLE,
    tableKeys,
} from './feature-registry.ts'

const ISLANDS = `import { defineIslands } from '@alecsibilia/ui-kit/logic'

export const islands = defineIslands({
    // The nav: hydrated at load. A comment with a } and a , in it.
    nav: {
        wake: 'load',
        load: () => import('./islands/shell-nav-island.tsx'),
    },
    chart: {
        wake: 'visible',
        load: () => import('./islands/report-chart-island.lazy.tsx'),
    },
})
`

const ROUTES = `export const routes = {
    Home: {
        path: '/',
        head: { title: 'Home, sweet { home', description: "It's" },
        page: lazyPage(() => import('./pages/home-page.tsx')),
    },
    NotFound: {
        path: null,
        page: lazyPage(() => import('./pages/not-found-page.tsx')),
    }
} as const satisfies RouteTable
`

describe('feature registries', () => {
    it('splits a table into its top-level entries, past strings and comments', () => {
        expect(
            findObjectLiteral({
                source: ISLANDS,
                anchor: ISLAND_TABLE,
            })?.entries.map((e) => e.key)
        ).toEqual(['nav', 'chart'])
        expect(
            tableKeys({ source: ROUTES, anchor: ROUTE_TABLE, test: () => true })
        ).toEqual(['Home', 'NotFound'])
        expect(
            findObjectLiteral({ source: 'const x = 1', anchor: ISLAND_TABLE })
        ).toBeUndefined()
    })

    it('adds an entry at the end, or before a named entry, at the table indent; never over a key', () => {
        const islands = addTableEntry({
            source: ISLANDS,
            anchor: ISLAND_TABLE,
            key: 'notes',
            entry: "notes: {\n    wake: 'load',\n},",
        })
        expect(islands).toContain(
            "report-chart-island.lazy.tsx'),\n    },\n    notes: {\n        wake: 'load',\n    },\n})"
        )
        // The route table's last entry has no trailing comma; NotFound stays last.
        const routes = addTableEntry({
            source: ROUTES,
            anchor: ROUTE_TABLE,
            key: 'Notes',
            entry: "Notes: {\n    path: '/notes',\n},",
            before: 'NotFound',
        })
        expect(
            tableKeys({
                source: routes!,
                anchor: ROUTE_TABLE,
                test: () => true,
            })
        ).toEqual(['Home', 'Notes', 'NotFound'])
        expect(
            addTableEntry({
                source: ISLANDS,
                anchor: ISLAND_TABLE,
                key: 'nav',
                entry: 'nav: {},',
            })
        ).toBeUndefined()
        const appended = addTableEntry({
            source: ROUTES,
            anchor: ROUTE_TABLE,
            key: 'Last',
            entry: 'Last: {},',
        })
        expect(appended).toContain('    },\n    Last: {},\n} as const')
    })

    it('removes the entries a test picks, comments included; the rest is unchanged', () => {
        const chartGone = removeTableEntries({
            source: ISLANDS,
            anchor: ISLAND_TABLE,
            test: (text) => text.includes('report-chart'),
        })
        expect(chartGone).toBe(
            ISLANDS.replace(/\n {4}chart: \{[\s\S]*?\n {4}\},/, '')
        )
        const navGone = removeTableEntries({
            source: ISLANDS,
            anchor: ISLAND_TABLE,
            test: (text) => text.includes('shell-nav'),
        })
        expect(navGone).not.toContain('The nav')
        expect(navGone).toContain('chart: {')
        // The last entry, without a trailing comma.
        const notFoundGone = removeTableEntries({
            source: ROUTES,
            anchor: ROUTE_TABLE,
            test: (text) => text.includes('not-found'),
        })
        expect(notFoundGone).toContain("home-page.tsx')),\n    },\n} as const")
        expect(
            removeTableEntries({
                source: ROUTES,
                anchor: ROUTE_TABLE,
                test: () => false,
            })
        ).toBeUndefined()
    })

    it("edits the lint config's feature list, keeping it A to Z and one per line", () => {
        const config = `{
    // comment
    "settings": {
        "ui-kit": {
            "features": [
                "account",
                "planner"
            ]
        }
    }
}
`
        expect(readFeatures(config)).toEqual(['account', 'planner'])
        const added = editFeatures({
            config,
            change: (f) => [...f, 'notes'],
        })
        expect(added).toBe(
            config.replace('"account",', '"account",\n                "notes",')
        )
        expect(
            editFeatures({
                config: added!,
                change: (f) => f.filter((x) => x !== 'notes'),
            })
        ).toBe(config)
        expect(editFeatures({ config, change: (f) => f })).toBeUndefined()
        expect(
            editFeatures({
                config: '{ "features": ["b", "a"] }',
                change: (f) => [...f, 'c'],
            })
        ).toBe('{ "features": ["b", "a", "c"] }')
        expect(readFeatures('{}')).toBeUndefined()
    })
})
