// The import matrix for apps built on the kit (directory-structure.md,
// section 3): which layer may import which, and which kit subpaths. Read
// by the `layer-imports` rule.
import { TABLES } from './app-layout.js'

/** A cell: any import (✓). */
export const VALUE = 'value'
/** A cell: `import type` only. */
export const TYPE = 'type'
/** A cell: only through `() => import(...)`. */
export const THUNK = 'thunk'
/** A cell: only through `() => import(...)` of a `.lazy` module. */
export const LAZY_THUNK = 'lazy-thunk'

const tables = (mode, names = [...TABLES]) =>
    Object.fromEntries(names.map((n) => [`table:${n}`, mode]))

const REGISTRIES = { queries: VALUE, mutations: VALUE }
const REGISTRY_TYPES = { queries: TYPE, mutations: TYPE }
const SERVER_ALL = {
    'server/functions': VALUE,
    'server/programs': VALUE,
    'server/services': VALUE,
    'server-root': VALUE,
}

/**
 * Rows of the matrix, by the importing file's layer: `app` maps a target
 * (a layer, `table:<name>`, `shell` or `entry`) to its cell; `kit` lists the
 * kit subpaths it may import as values; `lazyKit` the extra subpaths a lazy
 * (`.lazy`) file of that layer may import; `kitNames` the subpaths it may
 * import only some names from, as values (subpath to names).
 */
export const MATRIX = {
    // App components: styled view parts on plain HTML and SVG. Data comes
    // in as props; `For` and `Match` keep lists keyed and branches typed.
    components: {
        app: { lib: VALUE, schemas: TYPE, components: VALUE },
        kit: ['ui', 'ui/chart', 'logic', 'ui/html'],
        kitNames: { view: ['For', 'Match'] },
    },
    // `schemas/` type-only (a lib helper parses a wire shape it names).
    lib: { app: { lib: VALUE, schemas: TYPE }, kit: ['logic'] },
    schemas: { app: { lib: VALUE, schemas: VALUE }, kit: ['logic'] },
    // Models, commands and page models may read the pure-data tables a
    // model needs (the route table's paths, the live rooms declaration's
    // room refs). Not in the plan's matrix; the route model needs them.
    models: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            ...REGISTRY_TYPES,
            ...tables(VALUE, ['routes', 'live-rooms', 'browser-tasks']),
        },
        kit: ['logic', 'live'],
    },
    commands: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            ...REGISTRIES,
            ...tables(VALUE, ['routes', 'live-rooms', 'browser-tasks']),
        },
        kit: ['logic'],
    },
    'page-models': {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            commands: VALUE,
            ...REGISTRIES,
            ...tables(VALUE, ['routes', 'live-rooms', 'browser-tasks']),
        },
        kit: ['logic', 'live'],
    },
    // Browser tasks: browser-only work in its own chunk. Effect is allowed
    // here (`no-effect-value-import`); the app's server is not.
    'browser-tasks': {
        app: { lib: VALUE, schemas: VALUE, 'browser-tasks': VALUE },
        kit: ['logic', 'tasks'],
    },
    queries: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            ...REGISTRIES,
            'server/functions': VALUE,
        },
        kit: ['logic'],
    },
    views: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            'page-models': VALUE,
            ...REGISTRIES,
            views: VALUE,
            components: VALUE,
            ...tables(VALUE, ['islands']),
        },
        kit: ['view', 'ui', 'ui/chart', 'logic', 'live'],
    },
    islands: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            commands: VALUE,
            'page-models': VALUE,
            ...REGISTRIES,
            views: VALUE,
            components: VALUE,
            islands: LAZY_THUNK,
        },
        kit: ['view', 'ui', 'ui/chart', 'logic', 'live', 'live/cursors'],
        lazyKit: ['live/collab', 'ui/code-editor', 'ui/collab-text'],
    },
    pages: {
        app: {
            lib: VALUE,
            schemas: TYPE,
            models: VALUE,
            'page-models': VALUE,
            ...REGISTRIES,
            views: VALUE,
            components: VALUE,
            ...tables(VALUE, ['islands']),
            ...tables(TYPE, ['routes']),
        },
        kit: ['view', 'ui', 'ui/chart', 'logic'],
    },
    'server/functions': {
        app: {
            lib: VALUE,
            schemas: VALUE,
            'server/programs': VALUE,
            'server-root:layer': VALUE,
        },
        kit: ['server'],
    },
    'server/programs': {
        app: {
            lib: VALUE,
            schemas: VALUE,
            'server/programs': VALUE,
            'server/services': VALUE,
        },
        kit: ['server'],
    },
    // Services may read the resource declaration and the app's typed
    // bindings (`server/bindings.ts`, derived from it).
    'server/services': {
        app: {
            lib: VALUE,
            schemas: VALUE,
            'server/services': VALUE,
            'server-root:bindings': VALUE,
            ...tables(VALUE, ['live-rooms', 'resources']),
        },
        kit: ['server', 'live/server'],
    },
    // Not in the plan's matrix: `server/layer.ts` merges the services, and
    // `server/room-hooks.ts` holds the rooms' authorize/persist hooks.
    'server-root': {
        app: {
            lib: VALUE,
            schemas: VALUE,
            'server/programs': VALUE,
            'server/services': VALUE,
            'server-root': VALUE,
            ...tables(VALUE, ['live-rooms', 'resources']),
        },
        kit: ['server', 'live/server'],
    },
    table: {
        app: {
            lib: VALUE,
            islands: THUNK,
            pages: THUNK,
            'browser-tasks': THUNK,
            ...tables(VALUE),
        },
        kit: ['logic', 'live'],
    },
    shell: {
        app: {
            lib: VALUE,
            models: VALUE,
            'page-models': VALUE,
            ...REGISTRIES,
            views: VALUE,
            ...tables(VALUE),
        },
        kit: ['view', 'ui'],
    },
    // The entries also import the shell (`entry-server.tsx` renders
    // `app.tsx` inside `document.tsx`).
    entry: {
        app: { ...tables(VALUE), shell: VALUE },
        kit: ['client', 'render'],
    },
    worker: {
        app: { lib: VALUE, schemas: VALUE, ...SERVER_ALL, ...tables(VALUE) },
        kit: ['worker', 'server', 'live/server', 'render'],
    },
    alchemy: {
        app: { ...tables(VALUE, ['live-rooms', 'resources']) },
        kit: ['alchemy'],
    },
}
MATRIX.mutations = MATRIX.queries

/** The target key of a located import target (`models`, `table:routes`, ...). */
export const targetKey = (where) => {
    if (where.layer === 'table') return `table:${where.name}`
    return where.layer
}

/** The cell for `targetKey` in `row`, also matching `server-root:<name>`. */
export const cellFor = (row, where) => {
    const key = targetKey(where)
    if (row.app[key]) return row.app[key]
    if (where.layer === 'server-root' && row.app[`server-root:${where.name}`]) {
        return row.app[`server-root:${where.name}`]
    }
    return undefined
}

/**
 * The one file that may import a located target when it is an app
 * component's stylesheet (`components/x.component.css`): its component,
 * `components/x.component.tsx`. Undefined for any other target.
 */
export const componentCssOwner = (where) => {
    if (where.area !== 'src' || where.layer !== 'components') return undefined
    const match = /^components\/([^/]+)\.component\.css$/.exec(where.rel)
    return match ? `components/${match[1]}.component.tsx` : undefined
}

/** Short text of what a row may import, for messages. */
export const describeRow = (row) => {
    const app = Object.entries(row.app).map(([key, mode]) => {
        const name = key
            .replace(/^shell$/, 'app.tsx, document.tsx')
            .replace(/^table:(.*)$/, '$1.ts')
            .replace(/^server-root:(.*)$/, 'server/$1.ts')
        const shown = name.includes('.') ? `\`${name}\`` : `\`${name}/\``
        return mode === VALUE ? shown : `${shown} (${mode})`
    })
    const kit = row.kit.map((k) => `\`/${k}\``)
    const names = Object.entries(row.kitNames ?? {}).map(([k, list]) => {
        const shown = list.map((n) => `\`${n}\``).join(' and ')
        return `${shown} from \`/${k}\``
    })
    return [...app, ...kit, ...names].join(', ') || 'nothing of the app'
}
