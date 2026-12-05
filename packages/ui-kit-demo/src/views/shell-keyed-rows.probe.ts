import { routePathsOf } from '@alecsibilia/ui-kit/logic'
// Kit internal (no public export): the key function `For keyed` uses in kit lists.
import { byId } from '@alecsibilia/ui-kit/test/probe'
/**
 * Row-identity probe for the UI kit's keyed lists, on the browser build of
 * Solid (`bun --conditions=browser <this file>`); `shell-keyed-rows.test.ts` beside it
 * asserts on the JSON it prints.
 *
 * Drives `For` exactly like `<NavBar>` / `<StepStrip>` do (`keyed={byId}`,
 * the kit's key function) over the real model selectors (`navItems`,
 * `stepStripItems`), which return fresh objects on every change. `node`
 * stands in for the DOM a row creates once per mount; `binding` for a text
 * binding inside the row. For contrast, the same lists with identity keying
 * (Solid's default) remount every row on every change.
 */
import { createMemo, createRoot, createSignal, flush, For } from 'solid-js'

import {
    initialArchitectureModel,
    stepStripItems,
    updateArchitecture,
    type ArchitectureModel,
    type ArchitectureStepSpec,
} from '../models/architecture.model.ts'
import {
    initRouteModel,
    navItems,
    to,
    updateRoute,
    type RouteModel,
} from '../models/shell.model.ts'
import { routeAuth, routes } from '../routes.ts'

interface Row {
    readonly node: object
    readonly binding: () => string
}

type Keyed = 'byId' | 'identity'

function renderList<T extends { readonly id: string }>(
    items: () => readonly T[],
    keyed: Keyed,
    label: (item: T) => string,
    mounts: { count: number }
): () => readonly Row[] {
    const forProps =
        keyed === 'byId'
            ? {
                  get each() {
                      return items()
                  },
                  keyed: byId,
                  children: (item: () => T) => {
                      mounts.count += 1
                      return {
                          node: {},
                          binding: createMemo(() => label(item())),
                      }
                  },
              }
            : {
                  get each() {
                      return items()
                  },
                  children: (item: T) => {
                      mounts.count += 1
                      return { node: {}, binding: () => label(item) }
                  },
              }
    return (For as unknown as (p: typeof forProps) => () => readonly Row[])(
        forProps
    )
}

function navScenario(keyed: Keyed) {
    return createRoot((dispose) => {
        const [model, setModel] = createSignal<RouteModel>(
            initRouteModel(routePathsOf(routes), routeAuth, '/')
        )
        const mounts = { count: 0 }
        const rows = renderList(
            () => navItems(model()),
            keyed,
            (i) => `${i.id}:${i.active}`,
            mounts
        )
        const before = rows()
        const textsBefore = before.map((r) => r.binding())
        setModel(
            (m) =>
                updateRoute(m, { _tag: 'Navigated', to: to.architecture() })[0]
        )
        flush()
        const after = rows()
        const result = {
            keyed,
            mounts: mounts.count,
            sameNodes: before.every((r, i) => r.node === after[i]?.node),
            textsBefore,
            textsAfter: after.map((r) => r.binding()),
        }
        dispose()
        return result
    })
}

const STEPS: readonly ArchitectureStepSpec[] = [1, 2, 3].map((n) => ({
    id: `snip-${n}`,
    shortLabel: `0${n}`,
    title: `Step ${n}`,
    layer: 'Logic',
    controlsOnDemo: '',
    why: '',
    snippet: {
        id: `snip-${n}`,
        filename: `f${n}.ts`,
        code: `const a${n} = ${n};`,
        startLine: 1,
    },
}))

function stepScenario(keyed: Keyed) {
    return createRoot((dispose) => {
        const [model, setModel] = createSignal<ArchitectureModel>(
            initialArchitectureModel
        )
        const mounts = { count: 0 }
        const send = (msg: Parameters<typeof updateArchitecture>[1]) =>
            setModel((m) => updateArchitecture(m, msg)[0])
        const rows = renderList(
            () => stepStripItems(model(), STEPS, 0),
            keyed,
            (i) => `${i.id}:${i.active}:${i.feedbackCount}`,
            mounts
        )
        const before = rows()
        // A step change, then a snippet edit adding a // FEEDBACK: comment.
        send({
            _tag: 'StepSelected',
            step: { _tag: 'Snippet', index: 1 },
            totalSnippets: 3,
        })
        flush()
        send({
            _tag: 'SnippetEdited',
            snippetId: 'snip-2',
            code: 'const a2 = 2;\n// FEEDBACK: rename',
            originalCode: 'const a2 = 2;',
        })
        flush()
        const after = rows()
        const result = {
            keyed,
            rowCount: after.length,
            mounts: mounts.count,
            sameNodes: before.every((r, i) => r.node === after[i]?.node),
            textsAfter: after.map((r) => r.binding()),
        }
        dispose()
        return result
    })
}

console.log(
    JSON.stringify({
        nav: [navScenario('byId'), navScenario('identity')],
        steps: [stepScenario('byId'), stepScenario('identity')],
    })
)
