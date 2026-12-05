/**
 * Fine-grained `<Match>` probe. Must run with the browser build of Solid
 * (`bun --conditions=browser <this file>`) so the real client reactive graph
 * is exercised; `match.test.ts` spawns it and asserts on the JSON it
 * prints. Imports kit's `match.ts` directly (no JSX, no compiler needed).
 *
 * Two sources are checked: a plain signal (new object per change) and a
 * `createStore` + `reconcile` model field (what `createModel` produces).
 */
import {
    createMemo,
    createRoot,
    createSignal,
    createStore,
    flush,
    reconcile,
} from 'solid-js'

import { Match } from './match.ts'

type State =
    | { readonly _tag: 'Available' }
    | {
          readonly _tag: 'Blocked'
          readonly detail: string
          readonly failures: number
      }

interface Rendered {
    readonly node: object
    readonly binding?: () => string
}

function runScenario(kind: 'signal' | 'store'): Record<string, unknown> {
    const calls = { Available: 0, Blocked: 0 }
    const bindingRuns: string[] = []
    let blockedView: State | undefined

    return createRoot((dispose) => {
        let read: () => State
        let write: (next: State) => void
        if (kind === 'signal') {
            const [state, setState] = createSignal<State>({ _tag: 'Available' })
            read = state
            write = (next) => setState(() => next)
        } else {
            const [store, setStore] = createStore<{ availability: State }>({
                availability: { _tag: 'Available' },
            })
            read = () => store.availability
            write = (next) =>
                setStore(
                    reconcile({ availability: next } as { availability: State })
                )
        }

        const out = Match<State>({
            get on() {
                return read()
            },
            children: {
                Available: () => {
                    calls.Available += 1
                    return { node: {} }
                },
                Blocked: (b) => {
                    calls.Blocked += 1
                    blockedView = b
                    // `node` stands in for DOM created once per case run; `binding` for
                    // a text binding (`{b.detail}`), which must update on its own.
                    const binding = createMemo(() => {
                        const text = `${b.detail}#${b.failures}`
                        bindingRuns.push(text)
                        return text
                    })
                    return { node: {}, binding }
                },
            },
        }) as unknown as () => Rendered

        out()
        write({ _tag: 'Blocked', detail: 'ghost-1', failures: 1 })
        flush()
        const blockedA = out()
        const textA = blockedA.binding?.()
        write({ _tag: 'Blocked', detail: 'ghost-2', failures: 2 })
        flush()
        const blockedB = out()
        const textB = blockedB.binding?.()
        write({ _tag: 'Available' })
        flush()
        out()
        // A late reader of the torn-down Blocked case (event handler, async
        // callback) must still see the Blocked variant, not Available's shape.
        const stale = blockedView as Extract<State, { _tag: 'Blocked' }>
        const staleView = {
            tag: stale._tag,
            detail: stale.detail,
            failures: stale.failures,
            hasDetail: 'detail' in stale,
            keys: Object.keys(stale).sort(),
        }
        dispose()

        return {
            kind,
            sameNodeAcrossSameTagChange: blockedA.node === blockedB.node,
            textA,
            textB,
            calls,
            bindingRuns,
            staleView,
        }
    })
}

console.log(JSON.stringify([runScenario('signal'), runScenario('store')]))
